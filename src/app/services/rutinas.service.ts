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
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@angular/fire/firestore';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { Rutina } from '../models/practica.model';
import { diaSemana, diasEnMes } from '../utils/fechas';

/** Rutinas del usuario: users/{uid}/rutinas (sincronizadas en tiempo real). */
@Injectable({ providedIn: 'root' })
export class RutinasService {
  private firestore = inject(Firestore);
  private auth = inject(Auth);
  private injector = inject(EnvironmentInjector);

  readonly rutinas$: Observable<Rutina[]> = authState(this.auth).pipe(
    switchMap(user =>
      user
        ? this.run(() =>
            collectionData(
              query(collection(this.firestore, `users/${user.uid}/rutinas`), orderBy('nombre')),
              { idField: 'id' }
            ) as Observable<Rutina[]>
          ).pipe(
            catchError(e => {
              console.error('No se pudieron leer las rutinas', e);
              return of([] as Rutina[]);
            })
          )
        : of([] as Rutina[])
    )
  );

  /** `undefined` mientras carga la primera vez. */
  readonly rutinas = toSignal(this.rutinas$);

  readonly activas$ = this.rutinas$.pipe(map(rs => rs.filter(r => r.activa)));

  async crear(rutina: Rutina): Promise<string> {
    const ref = await this.run(() =>
      addDoc(collection(this.firestore, `users/${this.uid()}/rutinas`), {
        ...this.limpiar(rutina),
        creadaEn: serverTimestamp(),
        actualizadaEn: serverTimestamp(),
      })
    );
    return ref.id;
  }

  actualizar(id: string, rutina: Rutina) {
    return this.run(() =>
      updateDoc(doc(this.firestore, `users/${this.uid()}/rutinas/${id}`), {
        ...this.limpiar(rutina),
        actualizadaEn: serverTimestamp(),
      })
    );
  }

  /** Borra la rutina y devuelve una función que la restaura tal cual (mismo id). */
  async eliminar(id: string): Promise<() => Promise<void>> {
    const ruta = `users/${this.uid()}/rutinas/${id}`;
    const snap = await this.run(() => getDoc(doc(this.firestore, ruta)));
    const datos = snap.data();
    await this.run(() => deleteDoc(doc(this.firestore, ruta)));
    return async () => {
      if (datos) await this.run(() => setDoc(doc(this.firestore, ruta), datos));
    };
  }

  private uid(): string {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('No hay sesión iniciada');
    return uid;
  }

  /** Firestore no acepta `undefined`: lo pasamos a null y sacamos el id. */
  private limpiar(r: Rutina) {
    return {
      nombre: r.nombre.trim(),
      tipo: r.tipo,
      dias: r.tipo === 'diaria' ? [] : [...r.dias].sort((a, b) => a - b),
      activa: r.activa,
      bloques: r.bloques.map(b => ({
        id: b.id,
        titulo: b.titulo.trim(),
        minutos: Math.max(1, Math.round(b.minutos)),
        bpmObjetivo: b.bpmObjetivo ? Math.round(b.bpmObjetivo) : null,
        notas: (b.notas ?? '').trim(),
      })),
    };
  }

  private run<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }
}

/** ¿Esta rutina toca en esta fecha? */
export function rutinaToca(r: Rutina, fecha: Date): boolean {
  if (!r.activa) return false;
  if (r.tipo === 'diaria') return true;
  if (r.tipo === 'semanal') return r.dias.includes(diaSemana(fecha));
  // Mensual: si el día elegido no existe en el mes (ej. 31 en abril), toca el último día.
  const dia = fecha.getDate();
  const ultimo = diasEnMes(fecha);
  return r.dias.includes(dia) || (dia === ultimo && r.dias.some(d => d > ultimo));
}

export function minutosRutina(r: Rutina): number {
  return r.bloques.reduce((t, b) => t + (b.minutos || 0), 0);
}

export function nuevoIdBloque(): string {
  return Math.random().toString(36).slice(2, 10);
}
