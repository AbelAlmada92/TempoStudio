import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Firestore, doc, getDoc, serverTimestamp, setDoc } from '@angular/fire/firestore';
import { BehaviorSubject } from 'rxjs';
import { DatosPerfil, PerfilUsuario, PreferenciasTema } from '../models/perfil.model';
import { ThemeService } from './theme.service';

/**
 * Perfil del usuario en Firestore (colección `users`, un documento por uid).
 * Mantiene en memoria el perfil del usuario logueado (`perfil$`).
 */
@Injectable({ providedIn: 'root' })
export class PerfilService {
  private firestore = inject(Firestore);
  private injector = inject(EnvironmentInjector);
  private theme = inject(ThemeService);

  private readonly perfilSubject = new BehaviorSubject<PerfilUsuario | null>(null);
  readonly perfil$ = this.perfilSubject.asObservable();

  get perfil(): PerfilUsuario | null {
    return this.perfilSubject.value;
  }

  /** Lee el perfil (usa la copia en memoria si ya es del mismo usuario). */
  async cargar(uid: string, forzar = false): Promise<PerfilUsuario | null> {
    if (!forzar && this.perfil?.uid === uid) return this.perfil;

    const snap = await this.run(() => getDoc(doc(this.firestore, 'users', uid)));
    const perfil = snap.exists() ? ({ ...snap.data(), uid } as PerfilUsuario) : null;
    this.perfilSubject.next(perfil);
    if (perfil?.preferencias) this.theme.aplicar(perfil.preferencias);
    return perfil;
  }

  /** Documento mínimo que se crea al registrarse (el resto se completa en el onboarding). */
  async crearInicial(uid: string, email: string, nombre: string) {
    const datos: PerfilUsuario = {
      uid,
      email,
      nombre,
      apellido: '',
      instrumentoPrincipal: '',
      instrumentos: [],
      nivel: 'principiante',
      estilos: [],
      objetivoSemanalMin: 300,
      perfilCompleto: false,
      preferencias: this.theme.preferencias,
    };

    await this.run(() =>
      setDoc(doc(this.firestore, 'users', uid), { ...datos, creadoEn: serverTimestamp() })
    );
    this.perfilSubject.next(datos);
  }

  /** Guarda los datos del formulario de perfil y lo marca como completo. */
  async guardarDatos(uid: string, email: string, datos: DatosPerfil) {
    const cambios = { ...datos, uid, email, perfilCompleto: true };
    await this.run(() =>
      setDoc(
        doc(this.firestore, 'users', uid),
        { ...cambios, actualizadoEn: serverTimestamp() },
        { merge: true }
      )
    );
    this.perfilSubject.next({ ...(this.perfil ?? {}), ...cambios } as PerfilUsuario);
  }

  async guardarPreferencias(uid: string, preferencias: PreferenciasTema) {
    await this.run(() =>
      setDoc(doc(this.firestore, 'users', uid), { preferencias }, { merge: true })
    );
    if (this.perfil) this.perfilSubject.next({ ...this.perfil, preferencias });
  }

  /** Guarda (o quita, con null) la foto de perfil. */
  async guardarFoto(uid: string, foto: string | null) {
    await this.run(() => setDoc(doc(this.firestore, 'users', uid), { foto }, { merge: true }));
    if (this.perfil) this.perfilSubject.next({ ...this.perfil, foto });
  }

  limpiar() {
    this.perfilSubject.next(null);
  }

  private run<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }
}
