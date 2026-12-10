import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PerfilService } from '../../../services/perfil.service';

/**
 * Acceso al perfil desde la cabecera de cada pestaña (reemplaza la 6.ª pestaña, que no
 * entraba bien en celulares). Muestra la foto o las iniciales del usuario.
 * Va dentro de `<ion-buttons slot="end">`.
 */
@Component({
  selector: 'app-avatar-perfil',
  standalone: false,
  template: `
    <button type="button" class="avatar" routerLink="/tabs/perfil" [attr.aria-label]="'Perfil y ajustes' | t"
      [appTip]="'Perfil, apariencia y cuenta' | t" tipLado="abajo">
      @if (perfil()?.foto; as foto) {
        <img [src]="foto" alt="" />
      } @else {
        <span>{{ iniciales() }}</span>
      }
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      padding: 0 8px 0 4px;
    }
    .avatar {
      width: 36px;
      height: 36px;
      padding: 0;
      border: 2px solid var(--ion-card-background, var(--ion-background-color));
      border-radius: 50%;
      display: grid;
      place-items: center;
      overflow: hidden;
      background: var(--app-hero-gradient);
      color: #fff;
      font: inherit;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 0 0 1px var(--app-border);
    }
    .avatar:focus-visible {
      outline: 2px solid var(--ion-color-primary);
      outline-offset: 2px;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
})
export class AvatarPerfilComponent {
  readonly perfil = toSignal(inject(PerfilService).perfil$, { initialValue: null });

  iniciales(): string {
    const p = this.perfil();
    return ((p?.nombre?.[0] ?? '') + (p?.apellido?.[0] ?? '')).toUpperCase() || '?';
  }
}
