import { Injectable } from '@angular/core';
import { ResultadoCancion, TipoEnlace } from '../../models/biblioteca.model';

interface ItunesTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  primaryGenreName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  trackTimeMillis?: number;
}

/**
 * Búsqueda de canciones con la API pública de iTunes (no necesita clave).
 * https://performance-partners.apple.com/search-api
 */
@Injectable({ providedIn: 'root' })
export class ItunesService {
  private cache = new Map<string, ResultadoCancion[]>();

  async buscar(termino: string, limite = 25): Promise<ResultadoCancion[]> {
    const t = termino.trim();
    if (t.length < 2) return [];
    const clave = `${t.toLowerCase()}|${limite}`;
    const enCache = this.cache.get(clave);
    if (enCache) return enCache;

    const params = new URLSearchParams({
      term: t,
      media: 'music',
      entity: 'song',
      limit: String(limite),
      country: pais(),
    });
    const resp = await fetch(`https://itunes.apple.com/search?${params}`);
    if (!resp.ok) throw new Error(`iTunes respondió ${resp.status}`);
    const json = (await resp.json()) as { results: ItunesTrack[] };
    const resultados = json.results.filter(r => r.trackId && r.trackName).map(aResultado);
    this.cache.set(clave, resultados);
    return resultados;
  }
}

function aResultado(r: ItunesTrack): ResultadoCancion {
  return {
    itunesId: r.trackId,
    titulo: r.trackName,
    artista: r.artistName,
    album: r.collectionName ?? '',
    genero: r.primaryGenreName ?? '',
    anio: r.releaseDate ? new Date(r.releaseDate).getFullYear() : null,
    // La API da 100x100; pidiendo otro tamaño en la URL devuelve más resolución.
    portada: (r.artworkUrl100 ?? '').replace('100x100bb', '400x400bb'),
    preview: r.previewUrl ?? null,
    itunesUrl: r.trackViewUrl ?? '',
    duracionSeg: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : null,
  };
}

/** País de la tienda según el idioma del navegador (es-AR → AR). */
function pais(): string {
  const region = (navigator.language || '').split('-')[1];
  return region && /^[A-Za-z]{2}$/.test(region) ? region.toUpperCase() : 'US';
}

/** Búsquedas útiles en otros sitios para una canción (se guardan como enlaces). */
export function busquedasExternas(titulo: string, artista: string): { nombre: string; url: string; tipo: TipoEnlace; icon: string }[] {
  const q = encodeURIComponent(`${artista} ${titulo}`.trim());
  return [
    { nombre: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}`, tipo: 'video', icon: 'logo-youtube' },
    { nombre: 'Spotify', url: `https://open.spotify.com/search/${q}`, tipo: 'audio', icon: 'musical-note-outline' },
    { nombre: 'Songsterr (tabs)', url: `https://www.songsterr.com/?pattern=${q}`, tipo: 'tab', icon: 'grid-outline' },
    {
      nombre: 'Ultimate Guitar (acordes)',
      url: `https://www.ultimate-guitar.com/search.php?search_type=title&value=${q}`,
      tipo: 'tab',
      icon: 'grid-outline',
    },
    { nombre: 'Partituras (MuseScore)', url: `https://musescore.com/sheetmusic?text=${q}`, tipo: 'partitura', icon: 'document-text-outline' },
  ];
}

/** Adivina el tipo de enlace por la URL. */
export function tipoDeUrl(url: string): TipoEnlace {
  const u = url.toLowerCase();
  if (/youtube\.com|youtu\.be|vimeo\.com/.test(u)) return 'video';
  if (/spotify\.com|soundcloud\.com|music\.apple\.com|deezer\.com|bandcamp\.com/.test(u)) return 'audio';
  if (/songsterr|ultimate-guitar|tabs|cifraclub|lacuerda/.test(u)) return 'tab';
  if (/musescore|imslp|\.pdf($|\?)|partitura|sheet/.test(u)) return 'partitura';
  return 'otro';
}
