import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, authState } from '@angular/fire/auth';
import {
  Firestore,
  addDoc,
  collection,
  collectionData,
  deleteDoc,
  doc,
  getDoc,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  FieldValue,
} from '@angular/fire/firestore';
import { Observable, catchError, of, switchMap } from 'rxjs';
import { Pieza, ResultadoCancion } from '../../models/biblioteca.model';
import { ArchivosLocalesService } from './archivos-locales.service';

/** Biblioteca del usuario: users/{uid}/piezas (sincronizada en tiempo real). */
/** Un borrado que todavía se puede revertir. */
export interface Borrado {
  deshacer(): Promise<void>;
  confirmar(): Promise<void>;
}

@Injectable({ providedIn: 'root' })
export class PiezasService {
  private firestore = inject(Firestore);
  private auth = inject(Auth);
  private injector = inject(EnvironmentInjector);
  private archivos = inject(ArchivosLocalesService);

  readonly piezas$: Observable<Pieza[]> = authState(this.auth).pipe(
    switchMap(user =>
      user
        ? this.run(
            () =>
              collectionData(query(collection(this.firestore, `users/${user.uid}/piezas`), orderBy('titulo')), {
                idField: 'id',
              }) as Observable<Pieza[]>
          ).pipe(
            catchError(e => {
              console.error('No se pudo leer la biblioteca', e);
              return of([] as Pieza[]);
            })
          )
        : of([] as Pieza[])
    )
  );

  /** `undefined` mientras carga la primera vez. */
  readonly piezas = toSignal(this.piezas$);

  /** Pieza vacía para cargar a mano. */
  nueva(titulo: string, artista = ''): Pieza {
    return { titulo, artista, tipo: 'cancion', estado: 'pendiente', notas: '', enlaces: [], pdfs: [] };
  }

  /** Pieza a partir de un resultado de iTunes. */
  desdeItunes(r: ResultadoCancion): Pieza {
    return {
      ...this.nueva(r.titulo, r.artista),
      album: r.album || null,
      genero: r.genero || null,
      anio: r.anio,
      portada: r.portada || null,
      preview: r.preview,
      itunesId: r.itunesId,
      itunesUrl: r.itunesUrl || null,
      duracionSeg: r.duracionSeg,
    };
  }

  async crear(p: Pieza): Promise<string> {
    const ref = await this.run(() =>
      addDoc(collection(this.firestore, `users/${this.uid()}/piezas`), {
        ...limpiar(p),
        segundosPracticados: 0,
        ultimaPractica: null,
        creadaEn: serverTimestamp(),
        actualizadaEn: serverTimestamp(),
      })
    );
    return ref.id;
  }

  actualizar(id: string, cambios: Partial<Pieza>) {
    const { id: _omitido, ...resto } = cambios;
    return this.run(() =>
      updateDoc(doc(this.firestore, `users/${this.uid()}/piezas/${id}`), {
        ...sinUndefined(resto),
        actualizadaEn: serverTimestamp(),
      })
    );
  }

  /**
   * Borra la pieza. Devuelve cómo deshacerlo: `deshacer()` la vuelve a crear igual (mismo id,
   * así no se pierden sesiones vinculadas) y `confirmar()` borra recién ahí sus PDFs del dispositivo.
   */
  async eliminar(p: Pieza): Promise<Borrado> {
    const ruta = `users/${this.uid()}/piezas/${p.id}`;
    const snap = await this.run(() => getDoc(doc(this.firestore, ruta)));
    const datos = snap.data();
    await this.run(() => deleteDoc(doc(this.firestore, ruta)));
    return {
      deshacer: async () => {
        if (datos) await this.run(() => setDoc(doc(this.firestore, ruta), datos));
      },
      confirmar: async () => {
        await Promise.all(p.pdfs.map(f => this.archivos.eliminar(f.id).catch(() => undefined)));
      },
    };
  }

  /** Suma una sesión de práctica a la pieza (se llama al guardar una sesión vinculada). */
  registrarPractica(id: string, segundos: number, bpm: number | null) {
    const cambios: { [campo: string]: FieldValue | number } = {
      segundosPracticados: increment(Math.max(0, Math.round(segundos))),
      ultimaPractica: Date.now(),
      actualizadaEn: serverTimestamp(),
    };
    if (bpm) cambios['bpmActual'] = bpm;
    return this.run(() => updateDoc(doc(this.firestore, `users/${this.uid()}/piezas/${id}`), cambios));
  }

  private uid(): string {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('No hay sesión iniciada');
    return uid;
  }

  private run<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }
}

/** Firestore no acepta `undefined`. */
function sinUndefined<T extends object>(o: T): T {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v;
  return r as T;
}

function limpiar(p: Pieza) {
  const { id: _omitido, creadaEn: _c, actualizadaEn: _a, ...resto } = p;
  return sinUndefined({ ...resto, titulo: p.titulo.trim(), artista: (p.artista ?? '').trim() });
}

export function nuevoId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
