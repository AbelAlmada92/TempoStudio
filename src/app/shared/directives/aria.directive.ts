import { Directive, ElementRef, Input, inject } from '@angular/core';

type ElementoIonic = HTMLElement & { componentOnReady?: () => Promise<unknown> };

/**
 * `aria-label` que cambia (por ejemplo, al traducirse) en componentes de Ionic como `ion-button`.
 * Ionic vigila ese atributo y falla si cambia antes de que el componente termine de cargar,
 * así que se pone recién cuando está listo:
 *
 *   <ion-button [appAria]="'Volver' | t">…</ion-button>
 */
@Directive({ selector: '[appAria]', standalone: false })
export class AriaDirective {
  private el = inject(ElementRef<ElementoIonic>).nativeElement as ElementoIonic;
  private listo = this.el.componentOnReady ? this.el.componentOnReady() : Promise.resolve();

  @Input() set appAria(valor: string | null | undefined) {
    this.listo.then(() => {
      if (valor) this.el.setAttribute('aria-label', valor);
      else this.el.removeAttribute('aria-label');
    });
  }
}
