import { signal } from '@angular/core';

/**
 * Traducciones de la app, con cambio de idioma al instante (sin recargar).
 *
 * La clave de cada texto es el propio texto en español: así las plantillas se leen igual
 * que antes y, si falta una traducción, se muestra el español en vez de una clave rara.
 * Los demás idiomas viven en `en.ts`, `pt.ts` y `fr.ts` y se cargan solo cuando se eligen.
 *
 * Parámetros: `t('Hola, {nombre}', { nombre: 'Ana' })`.
 */

export type Idioma = 'es' | 'en' | 'pt' | 'fr';

export const IDIOMAS: { id: Idioma; nombre: string; locale: string }[] = [
  { id: 'es', nombre: 'Español', locale: 'es-AR' },
  { id: 'en', nombre: 'English', locale: 'en-US' },
  { id: 'pt', nombre: 'Português (Brasil)', locale: 'pt-BR' },
  { id: 'fr', nombre: 'Français', locale: 'fr-FR' },
];

export type Diccionario = Record<string, string>;

const CLAVE = 'ts-idioma';

const cargadores: Record<Exclude<Idioma, 'es'>, () => Promise<{ default: Diccionario }>> = {
  en: () => import('./en'),
  pt: () => import('./pt'),
  fr: () => import('./fr'),
};

/** Idioma activo (señal: lo que dependa de él se actualiza solo). */
export const idioma = signal<Idioma>('es');
let diccionario: Diccionario = {};

/** Traduce un texto escrito en español al idioma activo. */
export function t(texto: string, params?: Record<string, string | number | null | undefined>): string {
  const actual = idioma();
  let s = actual === 'es' ? texto : (diccionario[texto] ?? texto);
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] != null ? String(params[k]) : m));
  return s;
}

/** Locale para fechas y números (Intl) del idioma activo. */
export function locale(): string {
  return IDIOMAS.find(i => i.id === idioma())?.locale ?? 'es-AR';
}

export async function cambiarIdioma(id: Idioma): Promise<void> {
  diccionario = id === 'es' ? {} : (await cargadores[id]()).default;
  idioma.set(id);
  document.documentElement.lang = id;
  try {
    localStorage.setItem(CLAVE, id);
  } catch {
    /* modo privado: no se recuerda, no pasa nada */
  }
}

/** Idioma guardado o, la primera vez, el del dispositivo (si es uno de los disponibles). */
export function idiomaInicial(): Idioma {
  try {
    const guardado = localStorage.getItem(CLAVE) as Idioma | null;
    if (guardado && IDIOMAS.some(i => i.id === guardado)) return guardado;
  } catch {
    /* sin almacenamiento */
  }
  for (const l of navigator.languages ?? [navigator.language]) {
    const base = (l || '').slice(0, 2).toLowerCase();
    if (IDIOMAS.some(i => i.id === base)) return base as Idioma;
  }
  return 'es';
}

/** Se llama al arrancar la app (antes de mostrar nada, así no parpadea en español). */
export function iniciarIdioma(): Promise<void> {
  return cambiarIdioma(idiomaInicial()).catch(() => cambiarIdioma('es'));
}

// ---------- Fechas con el formato del idioma ----------

const capital = (s: string) => s.charAt(0).toLocaleUpperCase(locale()) + s.slice(1);

/** Lunes a domingo. */
function semana(formato: 'narrow' | 'short' | 'long'): string[] {
  const f = new Intl.DateTimeFormat(locale(), { weekday: formato });
  // 2024-01-01 fue lunes.
  return Array.from({ length: 7 }, (_, i) => capital(f.format(new Date(2024, 0, 1 + i)).replace('.', '')));
}

export const diasCortos = () => semana('narrow');
export const diasAbreviados = () => semana('short');
export const diasLargos = () => semana('long');

export function meses(formato: 'short' | 'long' = 'long'): string[] {
  const f = new Intl.DateTimeFormat(locale(), { month: formato });
  return Array.from({ length: 12 }, (_, i) => capital(f.format(new Date(2024, i, 1)).replace('.', '')));
}

/** Formatea una fecha con opciones de Intl en el idioma activo. */
export function fecha(valor: number | Date, opciones: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale(), opciones).format(valor);
}

export function numero(valor: number, decimales = 0): string {
  return valor.toLocaleString(locale(), { maximumFractionDigits: decimales });
}
