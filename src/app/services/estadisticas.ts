import { Sesion } from '../models/practica.model';
import { claveDia, inicioDia, sumarDias } from '../utils/fechas';

/**
 * Cálculos de la pestaña Progreso. Funciones puras sobre la lista de sesiones guardadas.
 */

/** Minutos practicados por día (clave 'YYYY-MM-DD'). */
export function minutosPorDia(sesiones: Sesion[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sesiones) m.set(s.dia, (m.get(s.dia) ?? 0) + s.segundos / 60);
  return m;
}

export function sesionesEntre(sesiones: Sesion[], desde: Date, hasta: Date): Sesion[] {
  const a = desde.getTime();
  const b = hasta.getTime();
  return sesiones.filter(s => s.inicio >= a && s.inicio < b);
}

export interface Resumen {
  minutos: number;
  sesiones: number;
  promedioMin: number;
  pomodoros: number;
  diasPracticados: number;
}

export function resumir(sesiones: Sesion[]): Resumen {
  const minutos = sesiones.reduce((t, s) => t + s.segundos / 60, 0);
  return {
    minutos,
    sesiones: sesiones.length,
    promedioMin: sesiones.length ? minutos / sesiones.length : 0,
    pomodoros: sesiones.reduce((t, s) => t + (s.pomodoros ?? 0), 0),
    diasPracticados: new Set(sesiones.map(s => s.dia)).size,
  };
}

/**
 * Racha de días seguidos con práctica (de al menos 1 minuto).
 * Si hoy todavía no practicaste, la racha que viene de ayer sigue viva.
 */
export function racha(porDia: Map<string, number>, hoy = new Date()): { actual: number; mejor: number } {
  const practico = (d: Date) => (porDia.get(claveDia(d)) ?? 0) >= 1;
  let d = inicioDia(hoy);
  if (!practico(d)) d = sumarDias(d, -1);
  let actual = 0;
  while (practico(d)) {
    actual++;
    d = sumarDias(d, -1);
  }

  const dias = [...porDia.entries()].filter(([, m]) => m >= 1).map(([k]) => k).sort();
  let mejor = 0;
  let corrida = 0;
  let anterior: string | null = null;
  for (const k of dias) {
    corrida = anterior && claveDia(sumarDias(new Date(anterior + 'T12:00:00'), 1)) === k ? corrida + 1 : 1;
    mejor = Math.max(mejor, corrida);
    anterior = k;
  }
  return { actual, mejor: Math.max(mejor, actual) };
}

/** Minutos por actividad (rutina o pieza), ordenado de mayor a menor; el resto va a "Otras". */
export function minutosPorActividad(sesiones: Sesion[], max = 6): { nombre: string; minutos: number }[] {
  const m = new Map<string, number>();
  for (const s of sesiones) m.set(s.rutinaNombre, (m.get(s.rutinaNombre) ?? 0) + s.segundos / 60);
  const orden = [...m.entries()].map(([nombre, minutos]) => ({ nombre, minutos })).sort((a, b) => b.minutos - a.minutos);
  if (orden.length <= max) return orden;
  const otras = orden.slice(max - 1).reduce((t, x) => t + x.minutos, 0);
  return [...orden.slice(0, max - 1), { nombre: 'Otras', minutos: otras }];
}

export interface PuntoTempo {
  fecha: number;
  bpm: number;
}

/**
 * Evolución del tempo por bloque (ejercicio, canción…): el BPM con el que se terminó
 * cada bloque en el que se usó el metrónomo. Solo bloques con al menos 2 registros.
 */
export function evolucionTempo(sesiones: Sesion[]): { titulo: string; puntos: PuntoTempo[] }[] {
  const m = new Map<string, PuntoTempo[]>();
  for (const s of [...sesiones].sort((a, b) => a.inicio - b.inicio)) {
    for (const b of s.bloques) {
      if (!b.bpm) continue;
      const titulo = b.titulo.trim();
      const lista = m.get(titulo) ?? [];
      lista.push({ fecha: s.inicio, bpm: b.bpm });
      m.set(titulo, lista);
    }
  }
  return [...m.entries()]
    .filter(([, p]) => p.length >= 2)
    .map(([titulo, puntos]) => ({ titulo, puntos }))
    .sort((a, b) => b.puntos.length - a.puntos.length);
}

/** Variación porcentual (null si no hay base para comparar). */
export function variacion(actual: number, anterior: number): number | null {
  if (anterior < 1) return null;
  return ((actual - anterior) / anterior) * 100;
}
