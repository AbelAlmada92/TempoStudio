/** Modelos de la fase 4: biblioteca de obras/canciones (módulos de práctica). */

export type TipoPieza = 'cancion' | 'obra' | 'ejercicio';
export type EstadoPieza = 'pendiente' | 'aprendiendo' | 'puliendo' | 'dominada';
export type TipoEnlace = 'video' | 'audio' | 'partitura' | 'tab' | 'otro';

export interface EnlacePieza {
  id: string;
  titulo: string;
  url: string;
  tipo: TipoEnlace;
}

/**
 * PDF adjunto. El archivo vive en el dispositivo (IndexedDB, ver ArchivosLocalesService);
 * en Firestore solo se guardan estos datos.
 */
export interface PdfPieza {
  id: string;
  nombre: string;
  bytes: number;
  agregadoEn: number;
}

/** users/{uid}/piezas/{id} */
export interface Pieza {
  id?: string;
  titulo: string;
  artista: string;
  tipo: TipoPieza;
  estado: EstadoPieza;
  album?: string | null;
  genero?: string | null;
  anio?: number | null;
  /** Carátula (URL de iTunes) */
  portada?: string | null;
  /** Fragmento de 30 s de iTunes */
  preview?: string | null;
  itunesId?: number | null;
  itunesUrl?: string | null;
  duracionSeg?: number | null;
  bpmObjetivo?: number | null;
  bpmActual?: number | null;
  tonalidad?: string | null;
  notas: string;
  enlaces: EnlacePieza[];
  pdfs: PdfPieza[];
  /** Práctica acumulada desde sesiones vinculadas */
  segundosPracticados?: number;
  ultimaPractica?: number | null;
  creadaEn?: unknown;
  actualizadaEn?: unknown;
}

/** Resultado de la búsqueda en iTunes. */
export interface ResultadoCancion {
  itunesId: number;
  titulo: string;
  artista: string;
  album: string;
  genero: string;
  anio: number | null;
  portada: string;
  preview: string | null;
  itunesUrl: string;
  duracionSeg: number | null;
}

export const ESTADOS_PIEZA: { id: EstadoPieza; nombre: string; color: string; icon: string }[] = [
  { id: 'pendiente', nombre: 'Por aprender', color: 'medium', icon: 'bookmark-outline' },
  { id: 'aprendiendo', nombre: 'Aprendiendo', color: 'warning', icon: 'construct-outline' },
  { id: 'puliendo', nombre: 'Puliendo', color: 'tertiary', icon: 'sparkles-outline' },
  { id: 'dominada', nombre: 'Dominada', color: 'success', icon: 'trophy-outline' },
];

export const TIPOS_PIEZA: { id: TipoPieza; nombre: string; icon: string }[] = [
  { id: 'cancion', nombre: 'Canción', icon: 'musical-notes-outline' },
  { id: 'obra', nombre: 'Obra', icon: 'document-text-outline' },
  { id: 'ejercicio', nombre: 'Ejercicio', icon: 'barbell-outline' },
];

export const TIPOS_ENLACE: { id: TipoEnlace; nombre: string; icon: string }[] = [
  { id: 'video', nombre: 'Video', icon: 'logo-youtube' },
  { id: 'audio', nombre: 'Audio', icon: 'headset-outline' },
  { id: 'partitura', nombre: 'Partitura', icon: 'document-text-outline' },
  { id: 'tab', nombre: 'Tablatura', icon: 'grid-outline' },
  { id: 'otro', nombre: 'Otro', icon: 'link-outline' },
];
