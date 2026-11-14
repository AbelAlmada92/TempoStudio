/** Utilidades de notas + afinaciones por instrumento para el afinador. */

export const NOTAS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const SOLFEO = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

/** 'E2' → 40, 'A4' → 69, 'C#3' → 49 */
export function notaAMidi(nota: string): number {
  const m = /^([A-G]#?)(-?\d)$/.exec(nota);
  if (!m) throw new Error(`Nota inválida: ${nota}`);
  return NOTAS.indexOf(m[1]) + (Number(m[2]) + 1) * 12;
}

export function midiAFrecuencia(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/** Número MIDI "continuo" (con decimales) de una frecuencia. */
export function frecuenciaAMidi(f: number, a4 = 440): number {
  return 69 + 12 * Math.log2(f / a4);
}

export function nombreMidi(midi: number) {
  const i = ((midi % 12) + 12) % 12;
  return { nota: NOTAS[i], solfeo: SOLFEO[i], octava: Math.floor(midi / 12) - 1 };
}

export interface Afinacion {
  id: string;
  nombre: string;
  /** De la cuerda más grave a la más aguda */
  cuerdas: string[];
}

const GUITARRA: Afinacion[] = [
  { id: 'estandar', nombre: 'Estándar', cuerdas: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'drop-d', nombre: 'Drop D', cuerdas: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'medio-tono', nombre: '½ tono abajo', cuerdas: ['D#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4'] },
  { id: 'dadgad', nombre: 'DADGAD', cuerdas: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
  { id: 'open-g', nombre: 'Open G', cuerdas: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
];

/** Afinaciones por id de instrumento (ver INSTRUMENTOS en catalogos.ts). */
export const AFINACIONES: Record<string, Afinacion[]> = {
  guitarra: GUITARRA,
  'guitarra-electrica': GUITARRA,
  bajo: [
    { id: 'estandar-4', nombre: '4 cuerdas', cuerdas: ['E1', 'A1', 'D2', 'G2'] },
    { id: 'estandar-5', nombre: '5 cuerdas', cuerdas: ['B0', 'E1', 'A1', 'D2', 'G2'] },
    { id: 'drop-d', nombre: 'Drop D', cuerdas: ['D1', 'A1', 'D2', 'G2'] },
  ],
  ukelele: [
    { id: 'estandar', nombre: 'Estándar (G alta)', cuerdas: ['G4', 'C4', 'E4', 'A4'] },
    { id: 'low-g', nombre: 'Low G', cuerdas: ['G3', 'C4', 'E4', 'A4'] },
  ],
  violin: [{ id: 'estandar', nombre: 'Estándar', cuerdas: ['G3', 'D4', 'A4', 'E5'] }],
  viola: [{ id: 'estandar', nombre: 'Estándar', cuerdas: ['C3', 'G3', 'D4', 'A4'] }],
  violonchelo: [{ id: 'estandar', nombre: 'Estándar', cuerdas: ['C2', 'G2', 'D3', 'A3'] }],
  contrabajo: [{ id: 'estandar', nombre: 'Estándar', cuerdas: ['E1', 'A1', 'D2', 'G2'] }],
};
