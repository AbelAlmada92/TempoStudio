import { Injectable, computed, inject, signal } from '@angular/core';
import { AudioContextService } from './audio-context.service';

export type NivelAcento = 'fuerte' | 'normal' | 'suave' | 'silencio';
export type Sonido = 'clic' | 'madera' | 'digital';
export type Subdivision = 1 | 2 | 3 | 4;

export interface Entrenador {
  activo: boolean;
  /** Cada cuántos compases sube el tempo */
  cadaCompases: number;
  /** Cuántos BPM sube cada vez */
  incremento: number;
  /** Tope de BPM */
  bpmMax: number;
}

export interface ConfigMetronomo {
  bpm: number;
  pulsos: number;
  figura: 4 | 8;
  subdivision: Subdivision;
  acentos: NivelAcento[];
  sonido: Sonido;
  volumen: number;
  entrenador: Entrenador;
}

export interface Pulso {
  beat: number;
  sub: number;
}

export const BPM_MIN = 30;
export const BPM_MAX = 300;
export const TAP_MINIMO = 4;
const TAP_VENTANA = 8;
const TAP_REINICIO_MS = 2500;
const CICLO_ACENTO: NivelAcento[] = ['fuerte', 'normal', 'suave', 'silencio'];

/** Cada cuánto se despierta el programador (ms) y cuánto audio agenda por adelantado (s). */
const INTERVALO_MS = 25;
const ANTICIPO_S = 0.1;

/**
 * Metrónomo con Web Audio.
 *
 * Usa la técnica de "lookahead scheduling": un timer liviano se despierta cada 25 ms y
 * agenda en el reloj de audio (muy preciso) todos los clics de los próximos 100 ms.
 * Así el tempo no se desfasa aunque el hilo principal esté ocupado.
 */
@Injectable({ providedIn: 'root' })
export class MetronomoService {
  private audio = inject(AudioContextService);
  private readonly storageKey = 'ts-metronomo';

  readonly config = signal<ConfigMetronomo>(this.leerGuardado());
  readonly sonando = signal(false);
  readonly pulso = signal<Pulso | null>(null);
  readonly compasesTocados = signal(0);

  readonly bpm = computed(() => this.config().bpm);
  readonly nombreTempo = computed(() => nombreTempo(this.config().bpm));

  private timer?: ReturnType<typeof setInterval>;
  private proximaNota = 0;
  private beat = 0;
  private sub = 0;
  private visuales: ReturnType<typeof setTimeout>[] = [];
  private taps: number[] = [];
  private tapReinicio?: ReturnType<typeof setTimeout>;
  /** Toques de la serie actual (0..TAP_MINIMO) para mostrar el progreso. */
  readonly tapCuenta = signal(0);
  /** Tempo estimado mientras se toca (se aplica recién al llegar a TAP_MINIMO). */
  readonly tapBpm = signal<number | null>(null);

  // ---------- Transporte ----------

  async iniciar() {
    if (this.sonando()) return;
    const ctx = await this.audio.reanudar();
    this.beat = 0;
    this.sub = 0;
    this.compasesTocados.set(0);
    this.proximaNota = ctx.currentTime + 0.06;
    this.sonando.set(true);
    this.timer = setInterval(() => this.programar(), INTERVALO_MS);
    this.programar();
  }

  detener() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.visuales.forEach(clearTimeout);
    this.visuales = [];
    this.sonando.set(false);
    this.pulso.set(null);
  }

  alternar() {
    return this.sonando() ? this.detener() : this.iniciar();
  }

  // ---------- Configuración ----------

  setBpm(bpm: number) {
    const v = Math.round(Math.min(BPM_MAX, Math.max(BPM_MIN, Number(bpm) || 120)));
    this.actualizar({ bpm: v });
  }

  sumarBpm(delta: number) {
    this.setBpm(this.config().bpm + delta);
  }

  setPulsos(pulsos: number) {
    const n = Math.min(12, Math.max(1, Math.round(pulsos)));
    const actuales = this.config().acentos;
    const acentos = Array.from({ length: n }, (_, i) => actuales[i] ?? (i === 0 ? 'fuerte' : 'normal'));
    if (this.beat >= n) this.beat = 0;
    this.actualizar({ pulsos: n, acentos });
  }

  /** Toca un pulso para rotar su acento: fuerte → normal → suave → silencio. */
  rotarAcento(i: number) {
    const acentos = [...this.config().acentos];
    const actual = CICLO_ACENTO.indexOf(acentos[i]);
    acentos[i] = CICLO_ACENTO[(actual + 1) % CICLO_ACENTO.length];
    this.actualizar({ acentos });
  }

  setEntrenador(parcial: Partial<Entrenador>) {
    this.actualizar({ entrenador: { ...this.config().entrenador, ...parcial } });
  }

  actualizar(parcial: Partial<ConfigMetronomo>) {
    this.config.update(c => ({ ...c, ...parcial }));
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.config()));
    } catch {
      /* sin almacenamiento */
    }
  }

  /**
   * Tap tempo: hacen falta TAP_MINIMO toques para fijar el tempo (con 1 o 2 es muy impreciso).
   * Después sigue afinando con el promedio de los últimos toques, descarta toques
   * muy desparejos y se reinicia tras TAP_REINICIO_MS sin tocar.
   */
  tap() {
    const ahora = performance.now();
    const ultimo = this.taps[this.taps.length - 1];
    if (ultimo !== undefined && ahora - ultimo > TAP_REINICIO_MS) this.taps = [];

    // Un intervalo que se aparta más de 40% de la mediana: empezamos una serie nueva.
    if (this.taps.length >= 3) {
      const intervalos = this.intervalosTap();
      const med = mediana(intervalos);
      const nuevo = ahora - ultimo!;
      if (Math.abs(nuevo - med) / med > 0.4) this.taps = [ultimo!];
    }

    this.taps.push(ahora);
    this.taps = this.taps.slice(-TAP_VENTANA);
    this.tapCuenta.set(Math.min(this.taps.length, TAP_MINIMO));

    clearTimeout(this.tapReinicio);
    this.tapReinicio = setTimeout(() => {
      this.taps = [];
      this.tapCuenta.set(0);
      this.tapBpm.set(null);
    }, TAP_REINICIO_MS);

    if (this.taps.length < 2) return;
    const intervalos = this.intervalosTap();
    const bpm = Math.round(60000 / (intervalos.reduce((a, b) => a + b, 0) / intervalos.length));
    this.tapBpm.set(Math.min(BPM_MAX, Math.max(BPM_MIN, bpm)));
    if (this.taps.length >= TAP_MINIMO) this.setBpm(bpm);
  }

  private intervalosTap(): number[] {
    return this.taps.slice(1).map((t, i) => t - this.taps[i]);
  }


  // ---------- Programador ----------

  private programar() {
    const ctx = this.audio.contexto;
    while (this.proximaNota < ctx.currentTime + ANTICIPO_S) {
      this.agendar(this.beat, this.sub, this.proximaNota);
      this.avanzar();
    }
  }

  private avanzar() {
    const { bpm, subdivision, pulsos } = this.config();
    this.proximaNota += 60 / bpm / subdivision;
    this.sub++;
    if (this.sub < subdivision) return;
    this.sub = 0;
    this.beat++;
    if (this.beat < pulsos) return;
    this.beat = 0;
    this.finDeCompas();
  }

  private finDeCompas() {
    const n = this.compasesTocados() + 1;
    this.compasesTocados.set(n);
    const { entrenador, bpm } = this.config();
    if (entrenador.activo && n % Math.max(1, entrenador.cadaCompases) === 0 && bpm < entrenador.bpmMax) {
      this.setBpm(Math.min(entrenador.bpmMax, bpm + entrenador.incremento));
    }
  }

  private agendar(beat: number, sub: number, tiempo: number) {
    const { acentos } = this.config();
    const acento = acentos[beat] ?? 'normal';
    // Las subdivisiones suenan suaves, salvo que el pulso esté en silencio.
    if (acento !== 'silencio') this.sonar(tiempo, sub === 0 ? acento : 'sub');

    // El indicador visual se sincroniza con el momento real del sonido.
    const espera = Math.max(0, (tiempo - this.audio.contexto.currentTime) * 1000);
    const id = setTimeout(() => {
      this.visuales = this.visuales.filter(v => v !== id);
      if (this.sonando()) this.pulso.set({ beat, sub });
    }, espera);
    this.visuales.push(id);
  }

  private sonar(t: number, nivel: Exclude<NivelAcento, 'silencio'> | 'sub') {
    const ctx = this.audio.contexto;
    const { sonido, volumen } = this.config();
    const factor = { fuerte: 1, normal: 0.7, suave: 0.4, sub: 0.3 }[nivel];
    const pico = Math.max(0.0002, volumen * factor);

    const tonos: Record<Sonido, Record<typeof nivel, number>> = {
      clic: { fuerte: 1760, normal: 1320, suave: 1320, sub: 990 },
      madera: { fuerte: 1250, normal: 900, suave: 900, sub: 700 },
      digital: { fuerte: 1046, normal: 784, suave: 784, sub: 587 },
    };
    const forma: Record<Sonido, OscillatorType> = { clic: 'sine', madera: 'triangle', digital: 'square' };
    const duracion = { clic: 0.035, madera: 0.07, digital: 0.06 }[sonido];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = forma[sonido];
    osc.frequency.setValueAtTime(tonos[sonido][nivel], t);
    if (sonido === 'madera') {
      // Pequeña caída de afinación: suena más "percusivo".
      osc.frequency.exponentialRampToValueAtTime(tonos[sonido][nivel] * 0.6, t + duracion);
    }
    const volFinal = sonido === 'digital' ? pico * 0.35 : pico; // la cuadrada suena más fuerte
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volFinal, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duracion + 0.02);
  }

  // ---------- Persistencia ----------

  private leerGuardado(): ConfigMetronomo {
    const base: ConfigMetronomo = {
      bpm: 100,
      pulsos: 4,
      figura: 4,
      subdivision: 1,
      acentos: ['fuerte', 'normal', 'normal', 'normal'],
      sonido: 'clic',
      volumen: 0.8,
      entrenador: { activo: false, cadaCompases: 4, incremento: 2, bpmMax: 160 },
    };
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const g = JSON.parse(raw) as Partial<ConfigMetronomo>;
        return { ...base, ...g, entrenador: { ...base.entrenador, ...(g.entrenador ?? {}) } };
      }
    } catch {
      /* ignorar */
    }
    return base;
  }
}

/** Nombre italiano aproximado del tempo. */
export function nombreTempo(bpm: number): string {
  if (bpm < 45) return 'Grave';
  if (bpm < 60) return 'Largo';
  if (bpm < 66) return 'Larghetto';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 156) return 'Allegro';
  if (bpm < 176) return 'Vivace';
  if (bpm < 200) return 'Presto';
  return 'Prestissimo';
}

function mediana(v: number[]): number {
  const o = [...v].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}
