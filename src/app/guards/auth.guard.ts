import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth, authState } from '@angular/fire/auth';
import { map, switchMap, take } from 'rxjs/operators';
import { PerfilService } from '../services/perfil.service';

/** Rutas privadas: si no hay sesión, al login. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);
  return authState(auth).pipe(
    take(1),
    map(user => (user ? true : router.createUrlTree(['/login'])))
  );
};

/** Login / registro: si ya hay sesión, directo a la app. */
export const noAuthGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);
  return authState(auth).pipe(
    take(1),
    map(user => (user ? router.createUrlTree(['/tabs']) : true))
  );
};

/**
 * Las pestañas requieren sesión + perfil musical completo.
 * Si el usuario todavía no completó su perfil, lo manda al onboarding.
 */
export const perfilCompletoGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);
  const perfiles = inject(PerfilService);
  return authState(auth).pipe(
    take(1),
    switchMap(async user => {
      if (!user) return router.createUrlTree(['/login']);
      try {
        const perfil = await perfiles.cargar(user.uid);
        return perfil?.perfilCompleto ? true : router.createUrlTree(['/onboarding']);
      } catch (e) {
        console.error('No se pudo leer el perfil', e);
        return router.createUrlTree(['/onboarding']);
      }
    })
  );
};
