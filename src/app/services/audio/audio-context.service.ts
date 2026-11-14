import { Injectable } from '@angular/core';

/**
 * Un único AudioContext para toda la app (metrónomo, afinador y, más adelante, grabación).
 * Los navegadores lo crean "suspendido" hasta que hay una interacción del usuario,
 * por eso siempre se pide con `reanudar()` desde un click.
 */
@Injectable({ providedIn: 'root' })
export class AudioContextService {
  private ctx?: AudioContext;

  get contexto(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' });
    return this.ctx;
  }

  async reanudar(): Promise<AudioContext> {
    const ctx = this.contexto;
    if (ctx.state === 'suspended') await ctx.resume();
    return ctx;
  }

  /** Campanita de aviso (fin de bloque, fin de pomodoro). `veces` = cantidad de toques. */
  async campana(veces = 2) {
    const ctx = await this.reanudar();
    const t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < veces; i++) {
      for (const [f, v] of [[1318.5, 0.25], [1975.5, 0.12]] as const) {
        const t = t0 + i * 0.32;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(v, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 1);
      }
    }
  }

  /** Tono de referencia (ej.: la nota de una cuerda en el afinador). */
  async tono(frecuencia: number, duracion = 1.6, volumen = 0.35) {
    const ctx = await this.reanudar();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frecuencia;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volumen, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duracion + 0.05);
  }
}
