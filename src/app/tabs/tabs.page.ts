import { Component, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { SesionEnCursoService } from '../services/sesion-en-curso.service';
import { reloj } from '../utils/fechas';

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  standalone: false,
})
export class TabsPage {
  private router = inject(Router);
  readonly sesion = inject(SesionEnCursoService);
  readonly reloj = reloj;

  /** La pastilla de "sesión en curso" no se muestra dentro de la propia sesión. */
  readonly enSesion = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(() => this.router.url.startsWith('/tabs/practica/sesion'))
    ),
    { initialValue: this.router.url.startsWith('/tabs/practica/sesion') }
  );
}
