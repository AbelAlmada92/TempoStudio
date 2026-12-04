import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import {
  Auth,
  User,
  authState,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from '@angular/fire/auth';
import { Observable } from 'rxjs';
import { PerfilService } from './perfil.service';
import { BienvenidaService } from './bienvenida.service';
import { environment } from '../../environments/environment';

/** true si environment.ts ya tiene la configuración real de Firebase. */
export function firebaseConfigurado(): boolean {
  return !environment.firebaseConfig.apiKey.startsWith('TU_');
}

/** Traduce los códigos de error de Firebase Auth a mensajes en español. */
export function mensajeErrorAuth(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  if (code.startsWith('auth/api-key') || code === 'auth/invalid-api-key') {
    return 'Falta configurar Firebase (revisá environment.ts).';
  }
  switch (code) {
    case 'auth/invalid-email':
      return 'El email no es válido.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email o contraseña incorrectos.';
    case 'auth/missing-password':
      return 'Ingresá tu contraseña.';
    case 'auth/email-already-in-use':
      return 'Ya existe una cuenta con ese email.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Probá de nuevo en unos minutos.';
    case 'auth/network-request-failed':
      return 'Sin conexión. Revisá tu internet.';
    case 'auth/operation-not-allowed':
      return 'El acceso con email no está habilitado en Firebase.';
    case 'permission-denied':
      return 'Firestore rechazó la operación. Revisá las reglas de seguridad.';
    default:
      return 'Ocurrió un error. Intentá de nuevo.';
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private bienvenida = inject(BienvenidaService);
  private auth = inject(Auth);
  private injector = inject(EnvironmentInjector);
  private perfiles = inject(PerfilService);

  readonly usuario$: Observable<User | null> = authState(this.auth);

  get usuarioActual(): User | null {
    return this.auth.currentUser;
  }

  async registrar(nombre: string, email: string, password: string) {
    const cred = await this.run(() =>
      createUserWithEmailAndPassword(this.auth, email.trim(), password)
    );
    await this.run(() => updateProfile(cred.user, { displayName: nombre.trim() }));
    await this.perfiles.crearInicial(cred.user.uid, cred.user.email ?? email.trim(), nombre.trim());
    return cred;
  }

  login(email: string, password: string) {
    return this.run(() => signInWithEmailAndPassword(this.auth, email.trim(), password));
  }

  recuperarPassword(email: string) {
    return this.run(() => sendPasswordResetEmail(this.auth, email.trim()));
  }

  async logout() {
    await this.run(() => signOut(this.auth));
    this.perfiles.limpiar();
    this.bienvenida.reiniciar();
  }

  /** Evita los warnings de AngularFire por llamar a Firebase fuera del contexto de inyección. */
  private run<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }
}
