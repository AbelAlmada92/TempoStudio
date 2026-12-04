import { InstrumentoBateria, PasoBateria, PatronBateria } from '../../models/estudio.model';

/**
 * Batería sintetizada con Web Audio (sin samples).
 * Las funciones reciben cualquier BaseAudioContext, así sirven igual para tocar en vivo
 * (AudioContext) y para exportar la mezcla (OfflineAudioContext).
 */

export const INSTRUMENTOS_BATERIA: { id: InstrumentoBateria; nombre: string; corto: string }[] = [
  { id: 'platillo', nombre: 'Platillo', corto: 'Plat.' },
  { id: 'abierto', nombre: 'Hi-hat abierto', corto: 'HH ab.' },
  { id: 'hihat', nombre: 'Hi-hat', corto: 'Hi-hat' },
  { id: 'tom', nombre: 'Tom', corto: 'Tom' },
  { id: 'rim', nombre: 'Aro (rim)', corto: 'Aro' },
  { id: 'caja', nombre: 'Caja', corto: 'Caja' },
  { id: 'bombo', nombre: 'Bombo', corto: 'Bombo' },
];

interface Estilo {
  id: string;
  nombre: string;
  pulsos: number;
  bpm: number;
  notas: Partial<Record<InstrumentoBateria, string>>;
}

/**
 * Patrones de un compás en semicorcheas: 'x' golpe, 'o' golpe suave, '.' silencio.
 */
export const ESTILOS_BATERIA: Estilo[] = [
  {
    id: 'rock',
    nombre: 'Rock',
    pulsos: 4,
    bpm: 110,
    notas: { bombo: 'x.......x.x.....', caja: '....x.......x...', hihat: 'x.x.x.x.x.x.x.x.' },
  },
  {
    id: 'pop',
    nombre: 'Pop',
    pulsos: 4,
    bpm: 100,
    notas: { bombo: 'x.....x.x.......', caja: '....x.......x...', hihat: 'x.o.x.o.x.o.x.o.' },
  },
  {
    id: 'balada',
    nombre: 'Balada',
    pulsos: 4,
    bpm: 72,
    notas: { bombo: 'x.........x.....', rim: '....x.......x...', hihat: 'x...x...x...x...' },
  },
  {
    id: 'funk',
    nombre: 'Funk',
    pulsos: 4,
    bpm: 98,
    notas: { bombo: 'x..x..x...x..x..', caja: '....x..o.o..x..o', hihat: 'xoxoxoxoxoxoxoxo' },
  },
  {
    id: 'disco',
    nombre: 'Disco',
    pulsos: 4,
    bpm: 118,
    notas: { bombo: 'x...x...x...x...', caja: '....x.......x...', hihat: 'x...x...x...x...', abierto: '..x...x...x...x.' },
  },
  {
    id: 'reggaeton',
    nombre: 'Reggaetón',
    pulsos: 4,
    bpm: 92,
    notas: { bombo: 'x...x...x...x...', caja: '...x..x....x..x.', hihat: 'x.x.x.x.x.x.x.x.' },
  },
  {
    id: 'bossa',
    nombre: 'Bossa nova',
    pulsos: 4,
    bpm: 130,
    notas: { bombo: 'x..xx..xx..xx..x', rim: 'x..x..x...x..x..', hihat: 'xxxxxxxxxxxxxxxx' },
  },
  {
    id: 'cumbia',
    nombre: 'Cumbia',
    pulsos: 4,
    bpm: 95,
    notas: { bombo: 'x.......x.......', rim: '....x.......x...', hihat: '..x...x...x...x.', tom: '...........x.x..' },
  },
  {
    id: 'vals',
    nombre: 'Vals (3/4)',
    pulsos: 3,
    bpm: 120,
    notas: { bombo: 'x...........', caja: '....x...x...', hihat: 'x...x...x...' },
  },
  {
    id: 'metronomo',
    nombre: 'Solo hi-hat',
    pulsos: 4,
    bpm: 90,
    notas: { hihat: 'x...x...x...x...' },
  },
];

export function patronVacio(pasos: number): Record<InstrumentoBateria, PasoBateria[]> {
  const n = {} as Record<InstrumentoBateria, PasoBateria[]>;
  for (const i of INSTRUMENTOS_BATERIA) n[i.id] = Array<PasoBateria>(pasos).fill(0);
  return n;
}

export function patronDeEstilo(id: string): { pasos: number; notas: Record<InstrumentoBateria, PasoBateria[]> } {
  const e = ESTILOS_BATERIA.find(x => x.id === id) ?? ESTILOS_BATERIA[0];
  const pasos = e.pulsos * 4;
  const notas = patronVacio(pasos);
  for (const [inst, txt] of Object.entries(e.notas) as [InstrumentoBateria, string][]) {
    notas[inst] = [...txt].slice(0, pasos).map(c => (c === 'x' ? 1 : c === 'o' ? 0.5 : 0)) as PasoBateria[];
  }
  return { pasos, notas };
}

export function bateriaInicial(): PatronBateria {
  return { activa: false, estilo: 'rock', ...patronDeEstilo('rock'), volumen: 0.8, mute: false };
}

/** Ajusta un patrón a otra cantidad de pasos (al cambiar el compás). */
export function adaptarPasos(b: PatronBateria, pasos: number): PatronBateria {
  if (b.pasos === pasos) return b;
  const notas = patronVacio(pasos);
  for (const i of INSTRUMENTOS_BATERIA) notas[i.id] = notas[i.id].map((_, k) => b.notas[i.id]?.[k] ?? 0);
  return { ...b, pasos, notas };
}

// ---------------------------------------------------------------------------
// Síntesis
// ---------------------------------------------------------------------------

const ruidos = new WeakMap<BaseAudioContext, AudioBuffer>();

function ruido(ctx: BaseAudioContext): AudioBuffer {
  let b = ruidos.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    let semilla = 12345;
    for (let i = 0; i < d.length; i++) {
      // Ruido blanco precalculado (1 s) que se reutiliza en cada golpe.
      semilla = (semilla * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (semilla / 0x7fffffff) * 2 - 1;
    }
    ruidos.set(ctx, b);
  }
  return b;
}

function envolvente(ctx: BaseAudioContext, t: number, pico: number, caida: number, ataque = 0.002): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pico), t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + caida);
  return g;
}

function fuenteRuido(ctx: BaseAudioContext, t: number, dur: number): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = ruido(ctx);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur);
  return s;
}

/** Toca un golpe en el momento `t` (tiempo del contexto) con intensidad `vel` (0..1). */
export function tocarGolpe(ctx: BaseAudioContext, destino: AudioNode, inst: InstrumentoBateria, t: number, vel = 1) {
  switch (inst) {
    case 'bombo': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      const g = envolvente(ctx, t, 1.0 * vel, 0.45);
      o.connect(g).connect(destino);
      o.start(t);
      o.stop(t + 0.5);
      // "Click" del parche
      const c = ctx.createOscillator();
      c.type = 'triangle';
      c.frequency.setValueAtTime(1200, t);
      const gc = envolvente(ctx, t, 0.25 * vel, 0.02, 0.0005);
      c.connect(gc).connect(destino);
      c.start(t);
      c.stop(t + 0.03);
      break;
    }
    case 'caja': {
      const n = fuenteRuido(ctx, t, 0.25);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1200;
      const gn = envolvente(ctx, t, 0.55 * vel, 0.2);
      n.connect(hp).connect(gn).connect(destino);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
      const go = envolvente(ctx, t, 0.45 * vel, 0.12);
      o.connect(go).connect(destino);
      o.start(t);
      o.stop(t + 0.15);
      break;
    }
    case 'rim': {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 1700;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1700;
      bp.Q.value = 4;
      const g = envolvente(ctx, t, 0.5 * vel, 0.04, 0.0005);
      o.connect(bp).connect(g).connect(destino);
      o.start(t);
      o.stop(t + 0.06);
      break;
    }
    case 'hihat':
    case 'abierto': {
      const dur = inst === 'hihat' ? 0.06 : 0.35;
      const n = fuenteRuido(ctx, t, dur + 0.05);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      const g = envolvente(ctx, t, (inst === 'hihat' ? 0.28 : 0.22) * vel, dur, 0.001);
      n.connect(hp).connect(g).connect(destino);
      break;
    }
    case 'tom': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(85, t + 0.3);
      const g = envolvente(ctx, t, 0.75 * vel, 0.35);
      o.connect(g).connect(destino);
      o.start(t);
      o.stop(t + 0.4);
      break;
    }
    case 'platillo': {
      const n = fuenteRuido(ctx, t, 1.6);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4500;
      const g = envolvente(ctx, t, 0.3 * vel, 1.5, 0.001);
      n.connect(hp).connect(g).connect(destino);
      break;
    }
  }
}

/** Clic del metrónomo del estudio (solo para guiarse; no va a la mezcla). */
export function tocarClic(ctx: BaseAudioContext, destino: AudioNode, t: number, fuerte: boolean) {
  const o = ctx.createOscillator();
  o.type = 'square';
  o.frequency.value = fuerte ? 1800 : 1200;
  const g = envolvente(ctx, t, fuerte ? 0.35 : 0.22, 0.04, 0.0005);
  o.connect(g).connect(destino);
  o.start(t);
  o.stop(t + 0.05);
}

/** Agenda todos los golpes del patrón entre `desde` y `hasta` (segundos de la canción). */
export function agendarBateria(
  ctx: BaseAudioContext,
  destino: AudioNode,
  b: PatronBateria,
  bpm: number,
  desde: number,
  hasta: number,
  /** Tiempo del contexto que corresponde al segundo 0 de la canción */
  origen: number
) {
  const paso = 60 / bpm / 4;
  const primero = Math.ceil(desde / paso - 1e-6);
  for (let k = primero; k * paso < hasta; k++) {
    const i = k % b.pasos;
    for (const inst of INSTRUMENTOS_BATERIA) {
      const v = b.notas[inst.id]?.[i] ?? 0;
      if (v) tocarGolpe(ctx, destino, inst.id, origen + k * paso, v);
    }
  }
}
