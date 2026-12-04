/** Modelos de la fase 5: estudio de grabación multipista. */

export type InstrumentoBateria = 'bombo' | 'caja' | 'rim' | 'hihat' | 'abierto' | 'tom' | 'platillo';

/** Valor de cada paso: 0 = nada, 1 = golpe, 0.5 = golpe suave. */
export type PasoBateria = 0 | 0.5 | 1;

export interface PatronBateria {
  activa: boolean;
  /** id del estilo de partida (ESTILOS_BATERIA) o 'personalizado' */
  estilo: string;
  /** Semicorcheas por compás (16 en 4/4, 12 en 3/4) */
  pasos: number;
  notas: Record<InstrumentoBateria, PasoBateria[]>;
  volumen: number;
  mute: boolean;
}

export interface PistaEstudio {
  id: string;
  nombre: string;
  color: string;
  /** Clave del audio original (WAV) en IndexedDB */
  audioId: string;
  /** Dónde empieza la pista en la línea de tiempo (s) */
  inicioSeg: number;
  duracionSeg: number;
  /** 0..1.5 */
  volumen: number;
  /** -1 (izquierda) .. 1 (derecha) */
  pan: number;
  mute: boolean;
  solo: boolean;
  /** Transposición en semitonos (-12 = una octava abajo) */
  semitonos: number;
  /** Filtro pasa-bajos para un sonido más "de bajo" */
  graves: boolean;
  /** Picos para dibujar la forma de onda (0..1) */
  picos: number[];
}

export interface ProyectoEstudio {
  id: string;
  nombre: string;
  bpm: number;
  /** Pulsos por compás (4 = 4/4, 3 = 3/4) */
  pulsos: number;
  /** Largo mínimo del proyecto en compases */
  compases: number;
  /** Compensación de latencia al grabar (ms) */
  latenciaMs: number;
  clicAlGrabar: boolean;
  cuentaPrevia: boolean;
  pistas: PistaEstudio[];
  bateria: PatronBateria;
  creadoEn: number;
  actualizadoEn: number;
}

export type FormatoMezcla = 'wav' | 'mp3';
