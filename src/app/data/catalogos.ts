import { Nivel } from '../models/perfil.model';

import { t } from '../i18n/i18n';
export interface Opcion {
  id: string;
  nombre: string;
}

export const INSTRUMENTOS: Opcion[] = [
  { id: 'guitarra', nombre: 'Guitarra' },
  { id: 'guitarra-electrica', nombre: 'Guitarra eléctrica' },
  { id: 'bajo', nombre: 'Bajo' },
  { id: 'piano', nombre: 'Piano / Teclado' },
  { id: 'bateria', nombre: 'Batería' },
  { id: 'percusion', nombre: 'Percusión' },
  { id: 'voz', nombre: 'Voz' },
  { id: 'violin', nombre: 'Violín' },
  { id: 'viola', nombre: 'Viola' },
  { id: 'violonchelo', nombre: 'Violonchelo' },
  { id: 'contrabajo', nombre: 'Contrabajo' },
  { id: 'ukelele', nombre: 'Ukelele' },
  { id: 'flauta', nombre: 'Flauta' },
  { id: 'clarinete', nombre: 'Clarinete' },
  { id: 'saxofon', nombre: 'Saxofón' },
  { id: 'trompeta', nombre: 'Trompeta' },
  { id: 'trombon', nombre: 'Trombón' },
  { id: 'otro', nombre: 'Otro' },
];

export const ESTILOS: Opcion[] = [
  { id: 'rock', nombre: 'Rock' },
  { id: 'pop', nombre: 'Pop' },
  { id: 'jazz', nombre: 'Jazz' },
  { id: 'blues', nombre: 'Blues' },
  { id: 'clasica', nombre: 'Clásica' },
  { id: 'folklore', nombre: 'Folklore' },
  { id: 'tango', nombre: 'Tango' },
  { id: 'metal', nombre: 'Metal' },
  { id: 'funk', nombre: 'Funk' },
  { id: 'soul', nombre: 'Soul / R&B' },
  { id: 'latin', nombre: 'Latin' },
  { id: 'cumbia', nombre: 'Cumbia' },
  { id: 'bossa', nombre: 'Bossa nova' },
  { id: 'reggae', nombre: 'Reggae' },
  { id: 'electronica', nombre: 'Electrónica' },
  { id: 'hiphop', nombre: 'Hip hop' },
  { id: 'country', nombre: 'Country' },
  { id: 'gospel', nombre: 'Gospel' },
];

export const NIVELES: { id: Nivel; nombre: string }[] = [
  { id: 'principiante', nombre: 'Principiante' },
  { id: 'intermedio', nombre: 'Intermedio' },
  { id: 'avanzado', nombre: 'Avanzado' },
  { id: 'profesional', nombre: 'Profesional' },
];

export interface Acento {
  id: string;
  nombre: string;
  hex: string;
}

/** Colores de acento que el usuario puede elegir en Perfil > Apariencia. */
export const ACENTOS: Acento[] = [
  { id: 'violeta', nombre: 'Violeta', hex: '#7c3aed' },
  { id: 'indigo', nombre: 'Índigo', hex: '#4f46e5' },
  { id: 'azul', nombre: 'Azul', hex: '#2563eb' },
  { id: 'turquesa', nombre: 'Turquesa', hex: '#0d9488' },
  { id: 'verde', nombre: 'Verde', hex: '#16a34a' },
  { id: 'ambar', nombre: 'Ámbar', hex: '#d97706' },
  { id: 'coral', nombre: 'Coral', hex: '#e11d48' },
  { id: 'grafito', nombre: 'Grafito', hex: '#475569' },
];

export const ACENTO_POR_DEFECTO = 'violeta';

export function nombreDe(lista: Opcion[], id: string): string {
  const nombre = lista.find(o => o.id === id)?.nombre;
  return nombre ? t(nombre) : id;
}
