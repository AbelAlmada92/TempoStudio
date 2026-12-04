import { Directive, ElementRef, HostListener, Input, OnDestroy, inject } from '@angular/core';

/**
 * Etiqueta de ayuda para botones (sobre todo los que son solo un ícono).
 *
 *   <ion-button appTip="Ajustes del pomodoro">…</ion-button>
 *
 * - Con mouse: aparece al dejar el puntero encima.
 * - Con el dedo: mantener apretado ~0,5 s (no dispara el botón).
 * - Con teclado: aparece al enfocar con Tab.
 */
@Directive({
  selector: '[appTip]',
  standalone: false,
})
export class TipDirective implements OnDestroy {
  @Input('appTip') texto = '';
  /** Posición preferida; si no entra en pantalla se da vuelta. */
  @Input() tipLado: 'arriba' | 'abajo' = 'arriba';

  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private burbuja?: HTMLDivElement;
  private espera?: ReturnType<typeof setTimeout>;
  private ocultar?: ReturnType<typeof setTimeout>;
  private presionLarga = false;

  @HostListener('mouseenter')
  onEnter() {
    this.programar(450);
  }

  @HostListener('mouseleave')
  @HostListener('blur')
  @HostListener('pointercancel')
  onLeave() {
    this.cerrar();
  }

  @HostListener('focusin', ['$event'])
  onFocus(ev: FocusEvent) {
    // Solo con teclado (no al tocar).
    if ((ev.target as HTMLElement)?.matches?.(':focus-visible')) this.programar(150);
  }

  @HostListener('focusout')
  onBlur() {
    this.cerrar();
  }

  @HostListener('touchstart')
  onTouchStart() {
    this.presionLarga = false;
    clearTimeout(this.espera);
    this.espera = setTimeout(() => {
      this.presionLarga = true;
      navigator.vibrate?.(10);
      this.mostrar();
      this.ocultar = setTimeout(() => this.cerrar(), 2200);
    }, 500);
  }

  @HostListener('touchend')
  @HostListener('touchmove')
  onTouchEnd() {
    clearTimeout(this.espera);
  }

  /** Si fue una presión larga, el toque solo mostró la ayuda: no activamos el botón. */
  @HostListener('click', ['$event'])
  onClick(ev: Event) {
    if (this.presionLarga) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      this.presionLarga = false;
      return;
    }
    this.cerrar();
  }

  @HostListener('contextmenu', ['$event'])
  onContextMenu(ev: Event) {
    if (this.presionLarga || this.burbuja) ev.preventDefault();
  }

  ngOnDestroy() {
    this.cerrar();
  }

  private programar(ms: number) {
    if (!this.texto) return;
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.mostrar(), ms);
  }

  private mostrar() {
    if (!this.texto || this.burbuja) return;
    const b = document.createElement('div');
    b.className = 'app-tip';
    b.setAttribute('role', 'tooltip');
    b.textContent = this.texto;
    document.body.appendChild(b);
    this.burbuja = b;

    const r = this.el.nativeElement.getBoundingClientRect();
    const t = b.getBoundingClientRect();
    const margen = 8;
    let arriba = this.tipLado === 'arriba';
    if (arriba && r.top - t.height - margen < 0) arriba = false;
    if (!arriba && r.bottom + t.height + margen > window.innerHeight) arriba = true;

    const top = arriba ? r.top - t.height - margen : r.bottom + margen;
    const left = Math.min(window.innerWidth - t.width - margen, Math.max(margen, r.left + r.width / 2 - t.width / 2));
    b.style.top = `${top}px`;
    b.style.left = `${left}px`;
    b.classList.add(arriba ? 'is-up' : 'is-down');
    requestAnimationFrame(() => b.classList.add('is-visible'));
  }

  private cerrar() {
    clearTimeout(this.espera);
    clearTimeout(this.ocultar);
    this.burbuja?.remove();
    this.burbuja = undefined;
  }
}
