import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Auth, authState } from '@angular/fire/auth';
import {
  Firestore,
  addDoc,
  collection,
  collectionData,
  deleteDoc,
  doc,
  limit,
  orderBy,
  query,
  where,
  Query,
  DocumentData,
} from '@angular/fire/firestore';
import { Observable, catchError, of, switchMap } from 'rxjs';
import { Sesion } from '../models/practica.model';

/** Sesiones de práctica: users/{uid}/sesiones (base de las estadísticas). */
@Injectable({ providedIn: 'root' })
export class SesionesService {
  private firestore = inject(Firestore);
  private auth = inject(Auth);
  private injector = inject(EnvironmentInjector);

  /** Sesiones cuyo inicio está entre `desde` y `hasta` (ms), en tiempo real. */
  rango$(desde: number, hasta: number): Observable<Sesion[]> {
    return this.escuchar(uid =>
      query(
        collection(this.firestore, `users/${uid}/sesiones`),
        where('inicio', '>=', desde),
        where('inicio', '<', hasta),
        orderBy('inicio', 'desc')
      )
    );
  }

  recientes$(cantidad = 5): Observable<Sesion[]> {
    return this.escuchar(uid =>
      query(collection(this.firestore, `users/${uid}/sesiones`), orderBy('inicio', 'desc'), limit(cantidad))
    );
  }

  async guardar(sesion: Sesion): Promise<string> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('No hay sesión iniciada');
    const { id: _omitido, ...datos } = sesion;
    const ref = await this.run(() => addDoc(collection(this.firestore, `users/${uid}/sesiones`), datos));
    return ref.id;
  }

  eliminar(id: string) {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('No hay sesión iniciada');
    return this.run(() => deleteDoc(doc(this.firestore, `users/${uid}/sesiones/${id}`)));
  }

  private escuchar(armar: (uid: string) => Query<DocumentData>): Observable<Sesion[]> {
    return authState(this.auth).pipe(
      switchMap(user =>
        user
          ? (this.run(() => collectionData(armar(user.uid), { idField: 'id' })) as Observable<Sesion[]>).pipe(
              catchError(e => {
                console.error('No se pudieron leer las sesiones', e);
                return of([] as Sesion[]);
              })
            )
          : of([] as Sesion[])
      )
    );
  }

  private run<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }
}
