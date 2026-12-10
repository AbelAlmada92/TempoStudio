import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { FormatoMezcla, PistaEstudio, ProyectoEstudio } from '../../models/estudio.model';
import { AudioContextService } from '../audio/audio-context.service';
import { ArchivosLocalesService } from '../biblioteca/archivos-locales.service';
import { agendarBateria, tocarClic } from './bateria';
import { calcularPicos, cambiarTono, codificarMp3, codificarWav, medirRetardo } from './dsp';
import { clavePitch } from './proyectos-estudio.service';
import { PantallaActivaService } from '../pantalla-activa.service';

export type EstadoTransporte = 'detenido' | 'reproduciendo' | 'grabando';

/** Grabación terminada, lista para convertirse en pista. */
export interface Toma {
  audioId: string;
  inicioSeg: number;
  duracionSeg: number;
  picos: number[];
}

interface NodosPista {
  gain: GainNode;
  pan: StereoPannerNode;
}

const ANTICIPO_S = 0.15;
const INTERVALO_MS = 25;
const MAX_IMPORTAR_SEG = 10 * 60;

/**
 * Código del AudioWorklet que captura el micrófono muestra por muestra, con la hora exacta
 * del reloj de audio. Así la toma queda alineada con lo que estaba sonando
 * (MediaRecorder no dice cuándo empieza realmente a grabar).
 */
const WORKLET = `
class TsGrabador extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(4096);
    this.n = 0;
    this.t0 = 0;
    this.vivo = true;
    this.port.onmessage = e => { if (e.data === 'fin') { this.enviar(); this.vivo = false; } };
  }
  enviar() {
    if (this.n) this.port.postMessage({ t: this.t0, d: this.buf.slice(0, this.n) });
    this.n = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      if (this.n === 0) this.t0 = currentTime;
      if (this.n + ch.length > this.buf.length) { this.enviar(); this.t0 = currentTime; }
      this.buf.set(ch, this.n);
      this.n += ch.length;
    }
    return this.vivo;
  }
}
registerProcessor('ts-grabador', TsGrabador);
`;

/**
 * Motor del estudio: reproduce las pistas y la batería en sincronía, graba nuevas tomas
 * sobre lo que suena y exporta la mezcla.
 */
@Injectable({ providedIn: 'root' })
export class MotorEstudioService {
  private audio = inject(AudioContextService);
  private archivos = inject(ArchivosLocalesService);

  readonly estado = signal<EstadoTransporte>('detenido');
  /** Segundo de la canción que está sonando (negativo durante la cuenta previa). */
  readonly posicion = signal(0);
  /** Nivel del micrófono (0..1) mientras se graba. */
  readonly nivelEntrada = signal(0);
  /** Pista que se está transponiendo y su avance (0..1). */
  readonly procesando = signal<{ pistaId: string; progreso: number } | null>(null);
  readonly activo = computed(() => this.estado() !== 'detenido');

  constructor() {
    // Pantalla encendida mientras se reproduce o se graba.
    const pantalla = inject(PantallaActivaService);
    effect(() => pantalla.marcar('estudio', this.activo()));
  }

  private proyecto: ProyectoEstudio | null = null;
  private cancelarProceso: (() => void) | null = null;
  private originales = new Map<string, AudioBuffer>();
  private transpuestos = new Map<string, AudioBuffer>();
  private pendientes = new Map<string, Promise<AudioBuffer>>();

  // Transporte
  private cero = 0; // tiempo del contexto que corresponde al segundo 0 de la canción
  private desde = 0;
  private fuentes: AudioBufferSourceNode[] = [];
  private nodos = new Map<string, NodosPista>();
  private master?: GainNode;
  private bateriaGain?: GainNode;
  private clicGain?: GainNode;
  private agendadoHasta = 0;
  private clicHasta = 0;
  private timer?: ReturnType<typeof setInterval>;
  private raf = 0;
  private alTerminar?: () => void;

  // Grabación
  private stream?: MediaStream;
  private entrada?: MediaStreamAudioSourceNode;
  private worklet?: AudioWorkletNode;
  private workletCargado = false;
  private trozos: { t: number; d: Float32Array }[] = [];
  private inicioToma = 0;

  // ---------- Proyecto ----------

  /** El componente avisa qué proyecto está abierto (se lee en vivo: cambios de patrón, volumen…). */
  usarProyecto(p: ProyectoEstudio) {
    this.proyecto = p;
    this.actualizarMezcla();
  }

  duracionCompas(p: ProyectoEstudio): number {
    return (60 / p.bpm) * p.pulsos;
  }

  /** Largo del proyecto: los compases definidos o hasta donde termine la última pista. */
  duracionTotal(p: ProyectoEstudio): number {
    const porCompases = p.compases * this.duracionCompas(p);
    const porPistas = Math.max(0, ...p.pistas.map(x => x.inicioSeg + x.duracionSeg));
    return Math.max(porCompases, porPistas);
  }

  /** Decodifica (y transpone si hace falta) todas las pistas antes de reproducir. */
  async preparar(p: ProyectoEstudio) {
    for (const pista of p.pistas) await this.buffer(pista);
  }

  // ---------- Transporte ----------

  async reproducir(desde: number, alTerminar?: () => void) {
    const p = this.proyecto;
    if (!p) return;
    this.detener();
    const ctx = await this.audio.reanudar();
    await this.preparar(p);
    this.alTerminar = alTerminar;
    this.iniciarTransporte(ctx, desde, ctx.currentTime + 0.08);
    this.estado.set('reproduciendo');
  }

  detener() {
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    for (const f of this.fuentes) {
      try {
        f.stop();
      } catch {
        /* ya terminó */
      }
      f.disconnect();
    }
    this.fuentes = [];
    this.nodos.clear();
    this.master?.disconnect();
    this.master = this.bateriaGain = this.clicGain = undefined;
    if (this.estado() === 'grabando') this.cortarCaptura();
    this.estado.set('detenido');
    this.nivelEntrada.set(0);
  }

  /** Aplica en vivo volumen, pan, mute y solo. */
  actualizarMezcla() {
    const p = this.proyecto;
    if (!p || !this.master) return;
    const haySolo = p.pistas.some(x => x.solo);
    const t = this.master.context.currentTime;
    for (const pista of p.pistas) {
      const n = this.nodos.get(pista.id);
      if (!n) continue;
      n.gain.gain.setTargetAtTime(audible(pista, haySolo) ? pista.volumen : 0, t, 0.015);
      n.pan.pan.setTargetAtTime(pista.pan, t, 0.015);
    }
    this.bateriaGain?.gain.setTargetAtTime(p.bateria.activa && !p.bateria.mute ? p.bateria.volumen : 0, t, 0.015);
  }

  private iniciarTransporte(ctx: AudioContext, desde: number, inicio: number) {
    const p = this.proyecto!;
    this.desde = desde;
    this.cero = inicio - desde;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.bateriaGain = ctx.createGain();
    this.bateriaGain.connect(this.master);
    this.clicGain = ctx.createGain();
    this.clicGain.gain.value = 0.8;
    this.clicGain.connect(ctx.destination);

    for (const pista of p.pistas) {
      const buf = this.bufferListo(pista);
      if (!buf) continue;
      const fin = pista.inicioSeg + buf.duration;
      if (fin <= desde) continue;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const nodos = this.cadena(ctx, src, pista, this.master);
      this.nodos.set(pista.id, nodos);
      const cuando = this.cero + pista.inicioSeg;
      const offset = Math.max(0, inicio - cuando);
      src.start(Math.max(cuando, inicio), offset);
      this.fuentes.push(src);
    }
    this.actualizarMezcla();

    this.agendadoHasta = desde;
    this.clicHasta = desde;
    this.timer = setInterval(() => this.programar(), INTERVALO_MS);
    this.programar();
    this.animar();
  }

  /** Batería y clic con "lookahead" (igual que el metrónomo). */
  private programar() {
    const p = this.proyecto;
    if (!p || !this.master) return;
    const ctx = this.master.context;
    const hasta = ctx.currentTime - this.cero + ANTICIPO_S;
    if (hasta <= this.agendadoHasta) return;
    if (this.bateriaGain && p.bateria.activa) {
      agendarBateria(ctx, this.bateriaGain, p.bateria, p.bpm, this.agendadoHasta, hasta, this.cero);
    }
    if (this.estado() === 'grabando' && p.clicAlGrabar && this.clicGain) this.agendarClic(p, this.agendadoHasta, hasta);
    this.agendadoHasta = hasta;
  }

  private agendarClic(p: ProyectoEstudio, desde: number, hasta: number) {
    const pulso = 60 / p.bpm;
    for (let k = Math.ceil(desde / pulso - 1e-6); k * pulso < hasta; k++) {
      if (k * pulso < this.clicHasta) continue;
      tocarClic(this.master!.context, this.clicGain!, this.cero + k * pulso, ((k % p.pulsos) + p.pulsos) % p.pulsos === 0);
    }
    this.clicHasta = hasta;
  }

  private animar() {
    const ctx = this.master?.context;
    if (!ctx || !this.proyecto) return;
    const pos = ctx.currentTime - this.cero;
    this.posicion.set(pos);
    if (this.estado() === 'reproduciendo' && pos >= this.duracionTotal(this.proyecto)) {
      this.detener();
      this.posicion.set(this.desde);
      this.alTerminar?.();
      return;
    }
    this.raf = requestAnimationFrame(() => this.animar());
  }

  private cadena(ctx: BaseAudioContext, src: AudioNode, pista: PistaEstudio, destino: AudioNode): NodosPista {
    let ultimo: AudioNode = src;
    if (pista.graves) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.Q.value = 0.7;
      ultimo.connect(lp);
      ultimo = lp;
    }
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    ultimo.connect(gain).connect(pan).connect(destino);
    return { gain, pan };
  }

  // ---------- Grabación ----------

  /** Pide el micrófono (una vez) con el procesamiento de voz apagado: queremos el sonido tal cual. */
  async prepararMicrofono(): Promise<void> {
    const ctx = await this.audio.reanudar();
    if (!this.stream || this.stream.getAudioTracks().every(t => t.readyState === 'ended')) {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.entrada = ctx.createMediaStreamSource(this.stream);
    }
    if (!this.workletCargado) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.workletCargado = true;
    }
  }

  /**
   * Mide la latencia de ida y vuelta (parlante → micrófono): hace sonar 8 clics y busca en
   * la grabación cuánto tardan en llegar. Necesita el parlante del dispositivo (con
   * auriculares el micrófono no escucha los clics). Devuelve los ms, o `null` si no se
   * pudieron detectar con claridad.
   */
  async calibrarLatencia(): Promise<number | null> {
    this.detener();
    await this.prepararMicrofono();
    const ctx = await this.audio.reanudar();

    const trozos: { t: number; d: Float32Array }[] = [];
    const nodo = new AudioWorkletNode(ctx, 'ts-grabador', { numberOfInputs: 1, numberOfOutputs: 1 });
    nodo.port.onmessage = (e: MessageEvent<{ t: number; d: Float32Array }>) => trozos.push(e.data);
    const silencio = ctx.createGain();
    silencio.gain.value = 0;
    this.entrada!.connect(nodo).connect(silencio).connect(ctx.destination);
    const salida = ctx.createGain();
    salida.connect(ctx.destination);

    const CLICS = 8;
    const SEPARACION = 0.5;
    const t0 = ctx.currentTime + 0.5;
    const tiempos = Array.from({ length: CLICS }, (_, k) => t0 + k * SEPARACION);
    tiempos.forEach(t => tocarClic(ctx, salida, t, true));

    try {
      await esperar((0.5 + CLICS * SEPARACION + 0.5) * 1000);
      nodo.port.postMessage('fin');
      await esperar(120);
    } finally {
      this.entrada?.disconnect(nodo);
      nodo.disconnect();
      silencio.disconnect();
      salida.disconnect();
    }
    return medirRetardo(trozos, tiempos, ctx.sampleRate);
  }

  /** Graba una toma nueva desde `desde`, escuchando las demás pistas (con cuenta previa opcional). */
  async grabar(desde: number) {
    const p = this.proyecto;
    if (!p) return;
    this.detener();
    await this.prepararMicrofono();
    const ctx = await this.audio.reanudar();
    await this.preparar(p);

    this.trozos = [];
    this.worklet = new AudioWorkletNode(ctx, 'ts-grabador', { numberOfInputs: 1, numberOfOutputs: 1 });
    this.worklet.port.onmessage = (e: MessageEvent<{ t: number; d: Float32Array }>) => {
      this.trozos.push(e.data);
      this.nivelEntrada.set(Math.min(1, rms(e.data.d) * 6));
    };
    // El worklet tiene que estar conectado al grafo para que el navegador lo ejecute.
    const silencio = ctx.createGain();
    silencio.gain.value = 0;
    this.entrada!.connect(this.worklet).connect(silencio).connect(ctx.destination);

    const cuenta = p.cuentaPrevia ? this.duracionCompas(p) : 0;
    const inicio = ctx.currentTime + 0.15 + cuenta;
    this.estado.set('grabando');
    this.iniciarTransporte(ctx, desde, inicio);
    // Cuenta previa: un compás de clics antes de empezar (aunque el clic esté apagado).
    if (cuenta) {
      const pulso = 60 / p.bpm;
      for (let k = 0; k < p.pulsos; k++) tocarClic(ctx, this.clicGain!, inicio - cuenta + k * pulso, k === 0);
    }
    // Lo que se toca en el segundo `desde` llega al micrófono con la latencia de ida y vuelta.
    this.inicioToma = inicio + p.latenciaMs / 1000;
  }

  /** Termina la grabación y guarda el audio. Devuelve null si no quedó nada útil. */
  async terminarGrabacion(): Promise<Toma | null> {
    if (this.estado() !== 'grabando' || !this.worklet) return null;
    const ctx = this.master!.context as AudioContext;
    const desde = this.desde;
    const finToma = ctx.currentTime;
    this.worklet.port.postMessage('fin');
    await new Promise(r => setTimeout(r, 60));
    const trozos = this.trozos;
    this.detener();

    const sr = ctx.sampleRate;
    const total = Math.max(0, Math.floor((finToma - this.inicioToma) * sr));
    if (total < sr * 0.3) return null;
    const datos = new Float32Array(total);
    for (const tr of trozos) {
      const off = Math.round((tr.t - this.inicioToma) * sr);
      for (let i = 0; i < tr.d.length; i++) {
        const j = off + i;
        if (j >= 0 && j < total) datos[j] = tr.d[i];
      }
    }

    const audioId = `est-${crypto.randomUUID?.() ?? Date.now().toString(36)}`;
    await this.archivos.guardar(audioId, codificarWav([datos], sr));
    const buf = ctx.createBuffer(1, total, sr);
    buf.copyToChannel(datos, 0);
    this.originales.set(audioId, buf);
    return { audioId, inicioSeg: desde, duracionSeg: total / sr, picos: calcularPicos(datos) };
  }

  private cortarCaptura() {
    this.worklet?.port.postMessage('fin');
    this.worklet?.disconnect();
    this.entrada?.disconnect();
    this.worklet = undefined;
    this.trozos = [];
  }

  /** Suelta el micrófono (al salir del estudio). */
  liberarMicrofono() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = undefined;
    this.entrada = undefined;
  }

  // ---------- Importar ----------

  async importar(archivo: File, inicioSeg: number): Promise<Toma> {
    const ctx = await this.audio.reanudar();
    const buf = await ctx.decodeAudioData(await archivo.arrayBuffer());
    if (buf.duration > MAX_IMPORTAR_SEG) throw new Error('largo');
    const canales = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
    const audioId = `est-${crypto.randomUUID?.() ?? Date.now().toString(36)}`;
    await this.archivos.guardar(audioId, codificarWav(canales, buf.sampleRate));
    this.originales.set(audioId, buf);
    return { audioId, inicioSeg, duracionSeg: buf.duration, picos: calcularPicos(canales[0]) };
  }

  // ---------- Buffers y transposición ----------

  private bufferListo(p: PistaEstudio): AudioBuffer | undefined {
    return p.semitonos ? this.transpuestos.get(clavePitch(p.audioId, p.semitonos)) : this.originales.get(p.audioId);
  }

  /** Buffer de la pista con su transposición aplicada (se calcula una vez y se guarda). */
  async buffer(p: PistaEstudio): Promise<AudioBuffer | undefined> {
    const listo = this.bufferListo(p);
    if (listo) return listo;
    const clave = p.semitonos ? clavePitch(p.audioId, p.semitonos) : p.audioId;
    let tarea = this.pendientes.get(clave);
    if (!tarea) {
      tarea = this.cargarBuffer(p).finally(() => this.pendientes.delete(clave));
      this.pendientes.set(clave, tarea);
    }
    try {
      return await tarea;
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') console.error('No se pudo cargar la pista', p.nombre, e);
      return undefined;
    }
  }

  private async cargarBuffer(p: PistaEstudio): Promise<AudioBuffer> {
    const ctx = this.audio.contexto;
    let original = this.originales.get(p.audioId);
    if (!original) {
      const blob = await this.archivos.obtener(p.audioId);
      if (!blob) throw new Error('El audio no está en este dispositivo');
      original = await ctx.decodeAudioData(await blob.arrayBuffer());
      this.originales.set(p.audioId, original);
    }
    if (!p.semitonos) return original;

    const clave = clavePitch(p.audioId, p.semitonos);
    const guardado = await this.archivos.obtener(clave);
    let buf: AudioBuffer;
    if (guardado) {
      buf = await ctx.decodeAudioData(await guardado.arrayBuffer());
    } else {
      const nc = original.numberOfChannels;
      const fuente = original;
      const destino = ctx.createBuffer(nc, original.length, original.sampleRate);
      this.procesando.set({ pistaId: p.id, progreso: 0 });
      try {
        const entrada = Array.from({ length: nc }, (_, c) => fuente.getChannelData(c));
        const salida = await this.transponer(entrada, p.semitonos, f => this.procesando.set({ pistaId: p.id, progreso: f }));
        salida.forEach((datos, c) => destino.copyToChannel(datos, c));
      } finally {
        this.procesando.set(null);
      }
      buf = destino;
      const canales = Array.from({ length: nc }, (_, c) => buf.getChannelData(c));
      this.archivos.guardar(clave, codificarWav(canales, buf.sampleRate)).catch(() => undefined);
    }
    this.transpuestos.set(clave, buf);
    return buf;
  }

  /**
   * Transpone los canales en un Web Worker (la pantalla sigue fluida). Si el navegador no
   * puede crear el worker, lo hace en el hilo principal cediendo cada tanto.
   */
  private transponer(canales: Float32Array[], semitonos: number, progreso: (f: number) => void): Promise<Float32Array[]> {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./tono.worker', import.meta.url), { type: 'module' });
    } catch {
      return this.transponerAca(canales, semitonos, progreso);
    }
    // Copias: transferir los datos originales vaciaría el AudioBuffer de la pista.
    const copias = canales.map(c => c.slice());
    return new Promise<Float32Array[]>((resolve, reject) => {
      const terminar = () => {
        worker.terminate();
        if (this.cancelarProceso === cancelar) this.cancelarProceso = null;
      };
      const cancelar = () => {
        terminar();
        reject(new DOMException('Cambio de tono cancelado', 'AbortError'));
      };
      this.cancelarProceso = cancelar;
      worker.onmessage = ({ data }) => {
        if (data.tipo === 'progreso') progreso(data.valor);
        else if (data.tipo === 'listo') {
          terminar();
          resolve(data.canales as Float32Array[]);
        } else if (data.tipo === 'error') {
          terminar();
          reject(new Error(data.mensaje));
        }
      };
      worker.onerror = e => {
        terminar();
        e.preventDefault();
        // El worker no pudo arrancar (WebView viejo, política del sitio): lo hacemos acá.
        this.transponerAca(canales, semitonos, progreso).then(resolve, reject);
      };
      worker.postMessage({ canales: copias, semitonos }, copias.map(c => c.buffer));
    });
  }

  private async transponerAca(canales: Float32Array[], semitonos: number, progreso: (f: number) => void) {
    const salida: Float32Array[] = [];
    for (let c = 0; c < canales.length; c++) {
      salida.push(await cambiarTono(canales[c], semitonos, f => progreso((c + f) / canales.length)));
    }
    return salida;
  }

  /** Corta el cambio de tono en curso (si lo hay). */
  cancelarTono() {
    this.cancelarProceso?.();
  }

  // ---------- Exportar ----------

  /** Renderiza la mezcla completa (pistas + batería) y la codifica. */
  async mezclar(p: ProyectoEstudio, formato: FormatoMezcla, progreso?: (f: number) => void): Promise<Blob> {
    await this.preparar(p);
    const sr = this.audio.contexto.sampleRate;
    const dur = this.duracionTotal(p) + 0.6; // cola para que no se corten los platillos
    const off = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
    const master = off.createGain();
    master.connect(off.destination);

    const haySolo = p.pistas.some(x => x.solo);
    for (const pista of p.pistas) {
      const buf = this.bufferListo(pista);
      if (!buf || !audible(pista, haySolo)) continue;
      const src = off.createBufferSource();
      src.buffer = buf;
      const n = this.cadena(off, src, pista, master);
      n.gain.gain.value = pista.volumen;
      n.pan.pan.value = pista.pan;
      src.start(pista.inicioSeg);
    }
    if (p.bateria.activa && !p.bateria.mute) {
      const g = off.createGain();
      g.gain.value = p.bateria.volumen;
      g.connect(master);
      agendarBateria(off, g, p.bateria, p.bpm, 0, this.duracionTotal(p), 0);
    }
    progreso?.(0.1);
    const render = await off.startRendering();
    progreso?.(0.4);

    // Si la suma satura, bajamos todo lo justo para que no distorsione.
    const canales = [render.getChannelData(0), render.getChannelData(1)];
    let pico = 0;
    for (const c of canales) for (let i = 0; i < c.length; i++) pico = Math.max(pico, Math.abs(c[i]));
    if (pico > 0.98) for (const c of canales) for (let i = 0; i < c.length; i++) c[i] *= 0.98 / pico;

    if (formato === 'mp3') return codificarMp3(canales, sr, f => progreso?.(0.4 + f * 0.6));
    const wav = codificarWav(canales, sr);
    progreso?.(1);
    return wav;
  }
}

export function audible(p: PistaEstudio, haySolo: boolean): boolean {
  return !p.mute && (!haySolo || p.solo);
}

function esperar(ms: number) {
  return new Promise(r => setTimeout(r, ms));
}

function rms(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length));
}
