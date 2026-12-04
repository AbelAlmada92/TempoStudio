import { Injectable } from '@angular/core';

const DB = 'tempostudio';
const STORE = 'archivos';
/** Datos estructurados (proyectos del estudio). */
const DATOS = 'datos';
const VERSION = 2;

/**
 * Archivos guardados en el dispositivo (IndexedDB): PDFs de la biblioteca y, en la fase 5,
 * grabaciones. Funciona igual en el navegador y dentro de la app de Android (WebView).
 *
 * Firebase Storage permitiría sincronizarlos entre dispositivos, pero hoy exige el plan
 * Blaze; esta clase aísla ese detalle para poder cambiarlo más adelante.
 */
@Injectable({ providedIn: 'root' })
export class ArchivosLocalesService {
  private db?: Promise<IDBDatabase>;

  async guardar(id: string, archivo: Blob): Promise<void> {
    await this.tx('readwrite', s => s.put(archivo, id));
    // Pide al navegador que no borre estos datos si se queda sin espacio.
    pedirPersistencia();
  }

  obtener(id: string): Promise<Blob | undefined> {
    return this.tx('readonly', s => s.get(id));
  }

  eliminar(id: string): Promise<void> {
    return this.tx('readwrite', s => s.delete(id)).then(() => undefined);
  }

  /** Tamaño en bytes de cada archivo cuya clave empieza con `prefijo` (no carga el contenido en memoria). */
  async tamanos(prefijo: string): Promise<Map<string, number>> {
    const db = await this.abrir();
    return new Promise((resolve, reject) => {
      const res = new Map<string, number>();
      const req = db
        .transaction(STORE, 'readonly')
        .objectStore(STORE)
        .openCursor(IDBKeyRange.bound(prefijo, prefijo + '￿'));
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return resolve(res);
        const v = c.value as Blob | undefined;
        res.set(String(c.key), v?.size ?? 0);
        c.continue();
      };
      req.onerror = () => reject(req.error);
    });
  }

  async existe(id: string): Promise<boolean> {
    const n = await this.tx<number>('readonly', s => s.count(id));
    return n > 0;
  }

  private abrir(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
        if (!req.result.objectStoreNames.contains(DATOS)) req.result.createObjectStore(DATOS);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  }

  // ---------- Datos (objetos JSON) ----------

  guardarDato<T>(clave: string, valor: T): Promise<void> {
    return this.tx('readwrite', s => s.put(valor, clave), DATOS).then(() => undefined);
  }

  obtenerDato<T>(clave: string): Promise<T | undefined> {
    return this.tx('readonly', s => s.get(clave), DATOS);
  }

  eliminarDato(clave: string): Promise<void> {
    return this.tx('readwrite', s => s.delete(clave), DATOS).then(() => undefined);
  }

  /** Todos los datos cuya clave empieza con `prefijo`. */
  listarDatos<T>(prefijo: string): Promise<T[]> {
    const rango = IDBKeyRange.bound(prefijo, prefijo + '￿');
    return this.tx('readonly', s => s.getAll(rango), DATOS);
  }

  private async tx<T>(modo: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest, store = STORE): Promise<T> {
    const db = await this.abrir();
    return new Promise<T>((resolve, reject) => {
      const req = op(db.transaction(store, modo).objectStore(store));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  }
}

/**
 * Pide almacenamiento persistente: sin esto el navegador puede borrar IndexedDB
 * (grabaciones, PDFs) cuando el dispositivo se queda sin espacio.
 * Devuelve si quedó protegido (`null` si el navegador no lo informa).
 */
export async function pedirPersistencia(): Promise<boolean | null> {
  const st = navigator.storage;
  if (!st?.persist) return null;
  try {
    if (await st.persisted()) return true;
    return await st.persist();
  } catch {
    return null;
  }
}

export function tamanoTexto(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
