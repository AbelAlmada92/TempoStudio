import { Injectable, NgZone, inject, signal } from '@angular/core';
import { PitchDetector } from 'pitchy';
import { AudioContextService } from './audio-context.service';
import { frecuenciaAMidi, midiAFrecuencia, nombreMidi } from '../../data/afinaciones';

export interface Lectura {
  frecuencia: number;
  /** MIDI de la nota objetivo (la más cercana, o la cuerda más cercana) */
  midiObjetivo: number;
  nota: string;
  solfeo: string;
  octava: number;
  /** Desvío en cents respecto de la nota objetivo (negativo = bajo) */
  cents: number;
}

/**
 * Claridad (0..1) que indica si el sonido tiene una altura definida.
 * Histéresis: hace falta más claridad para "enganchar" una nota que para mantenerla,
 * así la aguja no desaparece mientras la cuerda se va apagando.
 */
const CLARIDAD_ENGANCHE = 0.8;
const CLARIDAD_MANTENER = 0.7;
/** Piso absoluto del detector de silencio (RMS). Los micrófonos sin AGC captan señales muy bajas. */
const RMS_PISO = 0.0006;
/** Cuánto por encima del ruido de fondo tiene que estar la señal. */
const SOBRE_RUIDO = 2.2;
/** Con una nota ya enganchada alcanza con estar apenas sobre el ruido (la cuerda se va apagando). */
const SOBRE_RUIDO_MANTENER = 1.3;
/** Tiempo que se mantiene la última lectura tras dejar de sonar (ms). */
const RETENCION_MS = 1500;
const F_MIN = 25;
const F_MAX = 4200;

/**
 * Afinador: toma el micrófono, detecta la frecuencia fundamental con el
 * algoritmo McLeod (librería `pitchy`) y la convierte a nota + cents.
 *
 * Para que funcione con micrófonos de notebook o celular (señal muy baja):
 * - el umbral de silencio se adapta al ruido de fondo del ambiente,
 * - la señal se normaliza antes de detectar la altura,
 * - se filtra lo que no es útil (graves < 25 Hz y agudos > 2 kHz, donde casi no hay fundamentales).
 */
@Injectable({ providedIn: 'root' })
export class AfinadorService {
  private audio = inject(AudioContextService);
  private zone = inject(NgZone);
  private readonly storageKey = 'ts-afinador-a4';

  readonly activo = signal(false);
  readonly lectura = signal<Lectura | null>(null);
  readonly error = signal<string | null>(null);
  readonly a4 = signal<number>(this.leerA4());
  /** Nivel de entrada 0..1 (para el vúmetro). */
  readonly nivel = signal(0);
  /** true si se está captando sonido por encima del ruido de fondo. */
  readonly haysenal = signal(false);

  /** Si hay cuerdas (MIDI), se afina contra la cuerda más cercana; si no, cromático. */
  objetivos: number[] = [];

  private stream?: MediaStream;
  private nodos: AudioNode[] = [];
  private analizador?: AnalyserNode;
  private raf = 0;
  private historial: number[] = [];
  private centsSuaves: number | null = null;
  private ultimoSonido = 0;
  private enganchado = false;
  private ruido = RMS_PISO;
  private ultimoNivelUi = 0;

  async iniciar() {
    if (this.activo()) return;
    this.error.set(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('Este navegador no permite usar el micrófono (se necesita https o localhost).');
      return;
    }
    // El AudioContext se reanuda ANTES de pedir el micrófono, mientras el click del usuario sigue "vigente".
    const ctx = await this.audio.reanudar();
    try {
      // Sin cancelación de eco ni supresión de ruido: alteran la señal y la afinación.
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e) {
      const nombre = (e as DOMException)?.name;
      this.error.set(
        nombre === 'NotAllowedError'
          ? 'Necesitamos permiso para usar el micrófono. Habilitalo en la configuración del navegador o del teléfono.'
          : 'No se encontró un micrófono disponible.'
      );
      return;
    }
    if (ctx.state !== 'running') await ctx.resume();

    const fuente = ctx.createMediaStreamSource(this.stream);
    const pasaAltos = new BiquadFilterNode(ctx, { type: 'highpass', frequency: F_MIN, Q: 0.7 });
    const pasaBajos = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2000, Q: 0.5 });
    this.analizador = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0 });
    // Salida muda: algunos navegadores (Safari, WebView) no procesan nodos que no llegan al destino.
    const mudo = new GainNode(ctx, { gain: 0 });
    fuente.connect(pasaAltos).connect(pasaBajos).connect(this.analizador).connect(mudo).connect(ctx.destination);
    this.nodos = [fuente, pasaAltos, pasaBajos, this.analizador, mudo];

    const detector = PitchDetector.forFloat32Array(this.analizador.fftSize);
    // El volumen lo controlamos nosotros (umbral adaptativo), así que el detector no filtra por volumen.
    detector.minVolumeDecibels = -120;
    const buffer = new Float32Array(detector.inputLength);
    this.historial = [];
    this.centsSuaves = null;
    this.enganchado = false;
    this.ruido = RMS_PISO;
    this.activo.set(true);

    // El bucle corre fuera de Angular; solo entramos a la zona al actualizar señales.
    this.zone.runOutsideAngular(() => {
      const loop = () => {
        if (!this.analizador) return;
        this.analizador.getFloatTimeDomainData(buffer);
        this.procesar(buffer, detector, ctx.sampleRate);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    });
  }

  detener() {
    cancelAnimationFrame(this.raf);
    this.nodos.forEach(n => n.disconnect());
    this.nodos = [];
    this.stream?.getTracks().forEach(t => t.stop());
    this.analizador = undefined;
    this.stream = undefined;
    this.activo.set(false);
    this.lectura.set(null);
    this.nivel.set(0);
    this.haysenalSet(false);
  }

  setA4(valor: number) {
    const v = Math.min(450, Math.max(430, Math.round(valor)));
    this.a4.set(v);
    try {
      localStorage.setItem(this.storageKey, String(v));
    } catch {
      /* sin almacenamiento */
    }
  }

  private procesar(buffer: Float32Array, detector: PitchDetector<Float32Array>, sampleRate: number) {
    let suma = 0;
    let pico = 0;
    for (let i = 0; i < buffer.length; i++) {
      const v = buffer[i];
      suma += v * v;
      const a = v < 0 ? -v : v;
      if (a > pico) pico = a;
    }
    const rms = Math.sqrt(suma / buffer.length);
    const ahora = performance.now();

    // Ruido de fondo: baja rápido y sube lento, y no sube mientras hay una nota enganchada
    // (así una nota sostenida no se "come" el umbral).
    if (rms < this.ruido) this.ruido = this.ruido * 0.9 + rms * 0.1;
    else if (!this.enganchado) this.ruido = this.ruido * 0.995 + rms * 0.005;
    const umbral = Math.max(RMS_PISO, this.ruido * (this.enganchado ? SOBRE_RUIDO_MANTENER : SOBRE_RUIDO));
    const haySenal = rms > umbral;

    this.actualizarNivel(rms, ahora);
    this.haysenalSet(haySenal);

    let frecuencia = 0;
    let claridad = 0;
    if (haySenal && pico > 0) {
      // Normalizamos para que la detección no dependa del volumen del micrófono.
      const k = 1 / pico;
      for (let i = 0; i < buffer.length; i++) buffer[i] *= k;
      [frecuencia, claridad] = detector.findPitch(buffer, sampleRate);
    }

    const minimo = this.enganchado ? CLARIDAD_MANTENER : CLARIDAD_ENGANCHE;
    if (claridad < minimo || frecuencia < F_MIN || frecuencia > F_MAX) {
      this.enganchado = false;
      if (this.lectura() && ahora - this.ultimoSonido > RETENCION_MS) {
        this.historial = [];
        this.centsSuaves = null;
        this.zone.run(() => this.lectura.set(null));
      }
      return;
    }

    // Si la nota cambió mucho (otra cuerda), descartamos el historial para responder rápido.
    const ultima = this.historial[this.historial.length - 1];
    if (ultima && Math.abs(1200 * Math.log2(frecuencia / ultima)) > 80) {
      this.historial = [];
      this.centsSuaves = null;
    }

    this.enganchado = true;
    this.ultimoSonido = ahora;
    // Mediana de las últimas lecturas: elimina saltos sueltos (errores de octava, ruido).
    this.historial.push(frecuencia);
    if (this.historial.length > 7) this.historial.shift();
    const f = [...this.historial].sort((a, b) => a - b)[Math.floor(this.historial.length / 2)];

    const a4 = this.a4();
    const midi = frecuenciaAMidi(f, a4);
    const objetivo = this.objetivos.length
      ? this.objetivos.reduce((mejor, m) => (Math.abs(m - midi) < Math.abs(mejor - midi) ? m : mejor))
      : Math.round(midi);
    const centsCrudos = 1200 * Math.log2(f / midiAFrecuencia(objetivo, a4));

    // Suavizado exponencial de la aguja (si el objetivo cambia, arranca de cero).
    const anterior = this.lectura();
    this.centsSuaves =
      this.centsSuaves === null || anterior?.midiObjetivo !== objetivo
        ? centsCrudos
        : this.centsSuaves * 0.65 + centsCrudos * 0.35;

    const n = nombreMidi(objetivo);
    const cents = this.centsSuaves;
    this.zone.run(() => this.lectura.set({ frecuencia: f, midiObjetivo: objetivo, cents, ...n }));
  }

  /** Vúmetro en escala logarítmica (-60 dB … 0 dB), actualizado ~20 veces por segundo. */
  private actualizarNivel(rms: number, ahora: number) {
    if (ahora - this.ultimoNivelUi < 50) return;
    this.ultimoNivelUi = ahora;
    const db = 20 * Math.log10(Math.max(rms, 1e-6));
    const v = Math.max(0, Math.min(1, (db + 60) / 60));
    this.zone.run(() => this.nivel.set(v));
  }

  private haysenalSet(v: boolean) {
    if (this.haysenal() !== v) this.zone.run(() => this.haysenal.set(v));
  }

  private leerA4(): number {
    try {
      const v = Number(localStorage.getItem(this.storageKey));
      if (v >= 430 && v <= 450) return v;
    } catch {
      /* ignorar */
    }
    return 440;
  }
}
