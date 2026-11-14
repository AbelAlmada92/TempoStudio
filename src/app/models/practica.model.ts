/** Modelos de la fase 3: rutinas, sesiones de práctica y pomodoro. */

export type TipoRutina = 'diaria' | 'semanal' | 'mensual';

export interface BloqueRutina {
  id: string;
  titulo: string;
  minutos: number;
  bpmObjetivo?: number | null;
  notas?: string;
}

/** users/{uid}/rutinas/{id} */
export interface Rutina {
  id?: string;
  nombre: string;
  tipo: TipoRutina;
  /**
   * semanal: días de la semana 0..6 (0 = lunes … 6 = domingo)
   * mensual: días del mes 1..31
   * diaria: se ignora
   */
  dias: number[];
  bloques: BloqueRutina[];
  activa: boolean;
  creadaEn?: unknown;
  actualizadaEn?: unknown;
}

/** Un bloque tal como quedó al terminar la sesión. */
export interface BloqueSesion {
  titulo: string;
  minutosPlan: number;
  segundos: number;
  bpmObjetivo?: number | null;
  /** BPM del metrónomo al terminar el bloque (si se usó) */
  bpm?: number | null;
}

/** users/{uid}/sesiones/{id} */
export interface Sesion {
  id?: string;
  /** Inicio (ms desde epoch) */
  inicio: number;
  fin: number;
  /** Clave del día local 'YYYY-MM-DD' (para agrupar en el calendario) */
  dia: string;
  /** Tiempo practicado efectivo (sin pausas ni descansos) */
  segundos: number;
  rutinaId: string | null;
  rutinaNombre: string;
  bloques: BloqueSesion[];
  pomodoros: number;
  notas: string;
}

export interface ConfigPomodoro {
  trabajo: number;
  descansoCorto: number;
  descansoLargo: number;
  /** Cada cuántos pomodoros toca el descanso largo */
  cadaLargo: number;
  /** Empezar el descanso automáticamente al terminar un pomodoro */
  autoDescanso: boolean;
}

export type FasePomodoro = 'trabajo' | 'corto' | 'largo';
