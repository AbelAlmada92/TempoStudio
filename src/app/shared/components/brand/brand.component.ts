import { Component, Input } from '@angular/core';

/** Logo + nombre de la app. */
@Component({
  selector: 'app-brand',
  standalone: false,
  template: `
    <div class="brand" [class.brand--sm]="size === 'sm'">
      <div class="brand__badge" aria-hidden="true">
        <svg viewBox="0 0 64 64">
          <path d="M22 52h20l-6-38h-8z" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round" />
          <path d="M32 40l11-22" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" />
          <circle cx="43" cy="18" r="3.5" fill="currentColor" />
        </svg>
      </div>
      <div class="brand__word">
        <span>Tempo</span><span class="brand__accent">Studio</span>
      </div>
    </div>
  `,
  styles: `
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand__badge {
      width: 52px;
      height: 52px;
      border-radius: 16px;
      display: grid;
      place-items: center;
      color: #fff;
      background: var(--app-hero-gradient);
      box-shadow: 0 10px 24px rgba(var(--ion-color-primary-rgb), 0.32);
    }
    .brand__badge svg {
      width: 30px;
      height: 30px;
    }
    .brand__word {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .brand__accent {
      color: var(--ion-color-primary);
    }
    .brand--sm .brand__badge {
      width: 36px;
      height: 36px;
      border-radius: 11px;
    }
    .brand--sm .brand__badge svg {
      width: 22px;
      height: 22px;
    }
    .brand--sm .brand__word {
      font-size: 19px;
    }
  `,
})
export class BrandComponent {
  @Input() size: 'md' | 'sm' = 'md';
}
