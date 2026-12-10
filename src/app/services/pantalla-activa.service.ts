import { Injectable, effect, inject, signal } from '@angular/core';
import { MetronomoService } from './audio/metronomo.service';
import { SesionEnCursoService } from './sesion-en-curso.service';

/**
 * Mantiene la pantalla encendida mientras suena el metrónomo, corre una sesión de práctica
 * o el estudio reproduce/graba (Screen Wake Lock API; funciona en Chrome y en el WebView de
 * Android). Cuando todo se detiene, la pantalla vuelve a apagarse sola como siempre.
 */
@Injectable({ providedIn: 'root' })
export class PantallaActivaService {
  private metro = inject(MetronomoService);
  private sesion = inject(SesionEnCursoService);
  /** Otros motivos (ej.: el estudio reproduciendo), registrados por cada módulo. */
  private extras = signal<ReadonlySet<string>>(new Set());

  private bloqueo: WakeLockSentinel | null = null;
  private quiere = false;
  private pidiendo = false;

  constructor() {
    effect(() => {
      this.quiere = this.metro.sonando() || this.sesion.corriendo() || this.extras().size > 0;
      this.actualizar();
    });
    // El sistema suelta el bloqueo al pasar a segundo plano: lo pedimos de nuevo al volver.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.actualizar();
    });
  }

  /** Pide (o deja de pedir) la pantalla encendida por un motivo propio. */
  marcar(motivo: string, activo: boolean) {
    const actual = this.extras();
    if (actual.has(motivo) === activo) return;
    const nuevo = new Set(actual);
    if (activo) nuevo.add(motivo);
    else nuevo.delete(motivo);
    this.extras.set(nuevo);
  }

  private async actualizar() {
    const api = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!api) return;
    try {
      if (this.quiere && !this.bloqueo && !this.pidiendo && document.visibilityState === 'visible') {
        this.pidiendo = true;
        this.bloqueo = await api.request('screen').finally(() => (this.pidiendo = false));
        this.bloqueo.addEventListener('release', () => (this.bloqueo = null));
        // Si mientras esperábamos ya no hace falta, lo soltamos.
        if (!this.quiere) await this.soltar();
      } else if (!this.quiere && this.bloqueo) {
        await this.soltar();
      }
    } catch {
      // Batería baja o permiso denegado: no es grave, la pantalla se comporta como siempre.
      this.bloqueo = null;
    }
  }

  private async soltar() {
    const b = this.bloqueo;
    this.bloqueo = null;
    await b?.release().catch(() => undefined);
  }
}
