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

  /**
   * Alarma del pomodoro. Devuelve la duración aproximada en segundos.
   * `final`: true = fin de la práctica (más llamativa), false = fin del descanso.
   */
  async alarma(tipo: 'campana' | 'digital' | 'gong' | 'marimba', volumen = 0.8, final = true): Promise<number> {
    const ctx = await this.reanudar();
    const t0 = ctx.currentTime + 0.03;
    const v = Math.max(0.05, Math.min(1, volumen));
    switch (tipo) {
      case 'campana': {
        const veces = final ? 3 : 2;
        for (let i = 0; i < veces; i++) {
          this.nota(ctx, 1318.5, t0 + i * 0.32, 0.9, 0.3 * v, 'sine');
          this.nota(ctx, 1975.5, t0 + i * 0.32, 0.9, 0.14 * v, 'sine');
        }
        return veces * 0.32 + 0.9;
      }
      case 'digital': {
        // "bip-bip-bip-bip" de despertador, dos rondas.
        const rondas = final ? 2 : 1;
        for (let r = 0; r < rondas; r++) {
          for (let i = 0; i < 4; i++) {
            this.nota(ctx, 2093, t0 + r * 1 + i * 0.13, 0.08, 0.16 * v, 'square', 0.005);
          }
        }
        return rondas * 1;
      }
      case 'gong': {
        const f = final ? 98 : 131;
        for (const [m, g] of [[1, 0.5], [2.76, 0.18], [5.4, 0.08], [8.93, 0.04]] as const) {
          this.nota(ctx, f * m, t0, 3.2, g * v, 'sine', 0.01);
        }
        return 3.2;
      }
      case 'marimba': {
        // Arpegio: sube al terminar la práctica, baja al terminar el descanso.
        const notas = final ? [523.25, 659.25, 783.99, 1046.5] : [1046.5, 783.99, 659.25, 523.25];
        notas.forEach((f, i) => {
          this.nota(ctx, f, t0 + i * 0.14, 0.6, 0.32 * v, 'sine', 0.004);
          this.nota(ctx, f * 4, t0 + i * 0.14, 0.12, 0.05 * v, 'sine', 0.002);
        });
        return notas.length * 0.14 + 0.6;
      }
    }
  }

  /** Señal corta al empezar una fase: dos notas que suben (práctica) o bajan (descanso). */
  async inicio(practica: boolean, volumen = 0.6) {
    const ctx = await this.reanudar();
    const t0 = ctx.currentTime + 0.02;
    const [a, b] = practica ? [659.25, 987.77] : [783.99, 523.25];
    this.nota(ctx, a, t0, 0.25, 0.22 * volumen, 'triangle');
    this.nota(ctx, b, t0 + 0.12, 0.35, 0.22 * volumen, 'triangle');
  }

  /** Pitido suave (aviso previo). */
  async pip(volumen = 0.5) {
    const ctx = await this.reanudar();
    this.nota(ctx, 880, ctx.currentTime + 0.02, 0.18, 0.15 * volumen, 'sine');
  }

  private nota(ctx: AudioContext, f: number, t: number, dur: number, vol: number, tipo: OscillatorType, ataque = 0.01) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tipo;
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + ataque);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
}
