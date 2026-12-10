import { Injectable, inject, signal } from '@angular/core';
import { ProyectoEstudio } from '../../models/estudio.model';
import { ArchivosLocalesService, pedirPersistencia } from '../biblioteca/archivos-locales.service';
import { nuevoId } from '../biblioteca/piezas.service';
import { bateriaInicial } from './bateria';

const PREFIJO = 'estudio:';
/** Prefijo de los audios del estudio en el almacén de archivos. */
const PREFIJO_AUDIO = 'est-';

/** Espacio que ocupa el estudio en el dispositivo. */
export interface UsoEstudio {
  /** Bytes por proyecto (originales + versiones con tono cambiado en uso). */
  porProyecto: Record<string, number>;
  total: number;
  /** Lo que se liberó en la última limpieza automática. */
  liberado: number;
  /** `true` protegido, `false` el navegador puede borrarlo, `null` no se sabe. */
  persistente: boolean | null;
  /** Espacio libre aproximado que informa el navegador. */
  disponible: number | null;
}

/**
 * Proyectos del estudio. Se guardan en el dispositivo (IndexedDB) junto con sus audios:
 * las grabaciones pesan varios MB y no entran en Firestore.
 */
@Injectable({ providedIn: 'root' })
export class ProyectosEstudioService {
  private archivos = inject(ArchivosLocalesService);

  /** Lista ordenada por última modificación; `undefined` mientras carga. */
  readonly proyectos = signal<ProyectoEstudio[] | undefined>(undefined);
  readonly uso = signal<UsoEstudio | null>(null);

  /** Audios de pistas recién borradas que todavía se pueden recuperar con "Deshacer". */
  private protegidos = new Set<string>();

  protegerAudio(audioId: string, proteger: boolean) {
    if (proteger) this.protegidos.add(audioId);
    else this.protegidos.delete(audioId);
  }

  /** Escrituras en curso: la limpieza las espera para no borrar audios recién grabados. */
  private escrituras = Promise.resolve();

  async cargar() {
    try {
      const lista = await this.archivos.listarDatos<ProyectoEstudio>(PREFIJO);
      this.proyectos.set(lista.sort((a, b) => b.actualizadoEn - a.actualizadoEn));
    } catch (e) {
      console.error('No se pudieron leer los proyectos del estudio', e);
      this.proyectos.set([]);
    }
  }

  async obtener(id: string): Promise<ProyectoEstudio | undefined> {
    return this.archivos.obtenerDato<ProyectoEstudio>(PREFIJO + id);
  }

  async crear(nombre: string, bpm = 90): Promise<ProyectoEstudio> {
    const ahora = Date.now();
    const p: ProyectoEstudio = {
      id: nuevoId(),
      nombre: nombre.trim() || 'Proyecto sin nombre',
      bpm,
      pulsos: 4,
      compases: 8,
      latenciaMs: latenciaSugerida(),
      clicAlGrabar: true,
      cuentaPrevia: true,
      pistas: [],
      bateria: bateriaInicial(),
      creadoEn: ahora,
      actualizadoEn: ahora,
    };
    await this.guardar(p);
    return p;
  }

  async guardar(p: ProyectoEstudio) {
    const copia: ProyectoEstudio = { ...structuredClone(p), actualizadoEn: Date.now() };
    const escritura = this.archivos.guardarDato(PREFIJO + p.id, copia);
    this.escrituras = this.escrituras.then(() => escritura).catch(() => undefined);
    await escritura;
    this.proyectos.update(l => {
      const resto = (l ?? []).filter(x => x.id !== p.id);
      return [copia, ...resto];
    });
  }

  /** Borra el proyecto y todos sus audios (originales y transpuestos). */
  async eliminar(p: ProyectoEstudio) {
    for (const pista of p.pistas) await this.borrarAudios(pista.audioId);
    await this.archivos.eliminarDato(PREFIJO + p.id);
    this.proyectos.update(l => (l ?? []).filter(x => x.id !== p.id));
  }

  async borrarAudios(audioId: string) {
    const claves = [audioId];
    for (let s = -24; s <= 24; s++) if (s) claves.push(clavePitch(audioId, s));
    await Promise.all(claves.map(c => this.archivos.eliminar(c).catch(() => undefined)));
  }

  /**
   * Borra lo que ya no se usa (versiones con otro tono, audios de pistas que no están en
   * ningún proyecto), pide almacenamiento persistente y mide cuánto ocupa cada proyecto.
   */
  async revisarAlmacenamiento(): Promise<UsoEstudio> {
    await this.escrituras;
    const proyectos = await this.archivos.listarDatos<ProyectoEstudio>(PREFIJO);
    const enUso = new Map<string, string>(); // clave de audio -> id de proyecto
    for (const p of proyectos) {
      for (const x of p.pistas) {
        enUso.set(x.audioId, p.id);
        if (x.semitonos) enUso.set(clavePitch(x.audioId, x.semitonos), p.id);
      }
    }

    const tamanos = await this.archivos.tamanos(PREFIJO_AUDIO);
    const porProyecto: Record<string, number> = {};
    let total = 0;
    let liberado = 0;
    for (const [clave, bytes] of tamanos) {
      const proyecto = enUso.get(clave);
      if (proyecto) {
        porProyecto[proyecto] = (porProyecto[proyecto] ?? 0) + bytes;
        total += bytes;
      } else if (!this.protegidos.has(clave.split(':')[0])) {
        await this.archivos.eliminar(clave).catch(() => undefined);
        liberado += bytes;
      }
    }

    const persistente = await pedirPersistencia();
    let disponible: number | null = null;
    try {
      const est = await navigator.storage?.estimate?.();
      if (est?.quota != null) disponible = Math.max(0, est.quota - (est.usage ?? 0));
    } catch {
      /* el navegador no lo informa */
    }
    const uso: UsoEstudio = { porProyecto, total, liberado, persistente, disponible };
    this.uso.set(uso);
    return uso;
  }
}

export function clavePitch(audioId: string, semitonos: number): string {
  return `${audioId}:pitch:${semitonos}`;
}

/** Punto de partida razonable: lo que informa el navegador + un margen típico de entrada. */
function latenciaSugerida(): number {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const ms = ((ctx.baseLatency || 0) + ((ctx as AudioContext & { outputLatency?: number }).outputLatency || 0)) * 1000;
    ctx.close();
    return Math.round(Math.min(250, Math.max(20, ms + 20)));
  } catch {
    return 60;
  }
}
