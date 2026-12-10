import { Component, Input } from '@angular/core';

/**
 * Tarjeta "próximamente" para las secciones que se construyen en fases siguientes.
 * Muestra qué va a incluir la sección.
 */
@Component({
  selector: 'app-empty-state',
  standalone: false,
  template: `
    <div class="empty card">
      <div class="empty__icon"><ion-icon [name]="icon" aria-hidden="true"></ion-icon></div>
      <span class="empty__tag">{{ fase }}</span>
      <h2>{{ titulo }}</h2>
      <p>{{ descripcion }}</p>
      @if (items.length) {
        <ul>
          @for (item of items; track item) {
            <li><ion-icon name="checkmark-circle" aria-hidden="true"></ion-icon>{{ item }}</li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .empty {
      text-align: center;
      padding: 28px 22px;
    }
    .empty {
      position: relative;
      overflow: hidden;
    }
    /* Halo de color detrás del ícono */
    .empty::before {
      content: '';
      position: absolute;
      inset: -40% 10% auto;
      height: 220px;
      background: radial-gradient(closest-side, rgba(var(--ion-color-primary-rgb), 0.16), transparent);
      pointer-events: none;
    }
    .empty > * {
      position: relative;
    }
    .empty__icon {
      width: 72px;
      height: 72px;
      margin: 0 auto 14px;
      border-radius: 22px;
      display: grid;
      place-items: center;
      background: var(--app-brand-gradient);
      box-shadow: var(--app-glow);
      color: #fff;
      font-size: 34px;
      transform: rotate(-4deg);
    }
    .empty__tag {
      display: inline-block;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--app-chip-bg);
      color: var(--app-muted);
    }
    h2 {
      font-size: 20px;
      font-weight: 800;
      margin: 12px 0 6px;
    }
    p {
      color: var(--app-muted);
      margin: 0 auto;
      max-width: 380px;
      line-height: 1.5;
    }
    ul {
      list-style: none;
      padding: 0;
      margin: 20px auto 0;
      max-width: 360px;
      text-align: left;
      display: grid;
      gap: 10px;
    }
    li {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      font-size: 14px;
      line-height: 1.4;
    }
    li ion-icon {
      color: var(--ion-color-primary);
      font-size: 18px;
      flex-shrink: 0;
      margin-top: 1px;
    }
  `,
})
export class EmptyStateComponent {
  @Input() icon = 'sparkles-outline';
  @Input() titulo = '';
  @Input() descripcion = '';
  @Input() fase = 'Próximamente';
  @Input() items: string[] = [];
}
