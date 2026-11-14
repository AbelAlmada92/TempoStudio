import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { ConfigPomodoro, FasePomodoro } from '../models/practica.model';
import { AvisosService } from './avisos.service';

const ID_NOTIFICACION = 7001;

export const NOMBRE_FASE: Record<FasePomodoro, string> = {
  trabajo: 'Práctica',
  corto: 'Descanso corto',
  largo: 'Descanso largo',
};

/**
 * Temporizador pomodoro.
 * Se basa en la hora de finalización (no en restar segundos), así no se atrasa
 * si el navegador o el teléfono frenan los timers en segundo plano.
 */
@Injectable({ providedIn: 'root' })
export class PomodoroService {
  private avisos = inject(AvisosService);
  private readonly storageKey = 'ts-pomodoro';

  readonly config = signal<ConfigPomodoro>(this.leerConfig());
  readonly fase = signal<FasePomodoro>('trabajo');
  readonly corriendo = signal(false);
  /** Pomodoros de práctica completados desde el último reinicio. */
  readonly completados = signal(0);
  private readonly ahora = signal(Date.now());

  /** Emite cada vez que termina una fase (la fase que terminó). */
  readonly finDeFase = new Subject<FasePomodoro>();

  private finEn: number | null = null;
  private restanteMs = this.duracionMs('trabajo');
  private timer?: ReturnType<typeof setInterval>;

  readonly restanteSeg = computed(() => {
    this.ahora();
    return Math.ceil(this.restanteActualMs() / 1000);
  });

  readonly progreso = computed(() => {
    const total = this.duracionMs(this.fase());
    return total ? 1 - (this.restanteSeg() * 1000) / total : 0;
  });

  readonly esDescanso = computed(() => this.fase() !== 'trabajo');

  iniciar() {
    if (this.corriendo()) return;
    this.finEn = Date.now() + this.restanteMs;
    this.corriendo.set(true);
    this.timer = setInterval(() => this.tick(), 250);
    this.avisos.programar(
      ID_NOTIFICACION,
      this.fase() === 'trabajo' ? '¡Pomodoro terminado!' : '¡Se terminó el descanso!',
      this.fase() === 'trabajo' ? 'Tomate un descanso.' : 'Volvé a practicar.',
      this.restanteMs
    );
  }

  pausar() {
    if (!this.corriendo()) return;
    this.restanteMs = this.restanteActualMs();
    this.finEn = null;
    this.corriendo.set(false);
    clearInterval(this.timer);
    this.avisos.cancelar(ID_NOTIFICACION);
  }

  alternar() {
    return this.corriendo() ? this.pausar() : this.iniciar();
  }

  /** Vuelve al primer pomodoro de práctica. */
  reiniciar() {
    this.pausar();
    this.completados.set(0);
    this.irAFase('trabajo');
  }

  /** Termina la fase actual ya (sin aviso sonoro). */
  saltar() {
    this.terminarFase(false);
  }

  setConfig(parcial: Partial<ConfigPomodoro>) {
    this.config.update(c => ({ ...c, ...parcial }));
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.config()));
    } catch {
      /* sin almacenamiento */
    }
    // Si no está corriendo, la fase actual toma la nueva duración.
    if (!this.corriendo()) {
      this.restanteMs = this.duracionMs(this.fase());
      this.ahora.set(Date.now());
    }
  }

  private tick() {
    this.ahora.set(Date.now());
    if (this.finEn !== null && Date.now() >= this.finEn) this.terminarFase(true);
  }

  private terminarFase(conAviso: boolean) {
    const termino = this.fase();
    const seguia = this.corriendo();
    this.pausar();

    let siguiente: FasePomodoro = 'trabajo';
    if (termino === 'trabajo') {
      const n = this.completados() + 1;
      this.completados.set(n);
      siguiente = n % Math.max(1, this.config().cadaLargo) === 0 ? 'largo' : 'corto';
    }
    this.irAFase(siguiente);
    if (conAviso) this.avisos.sonar(termino === 'trabajo' ? 2 : 3);
    this.finDeFase.next(termino);

    // El descanso puede arrancar solo; la vuelta a practicar la decide el usuario.
    if (seguia && siguiente !== 'trabajo' && this.config().autoDescanso) this.iniciar();
  }

  private irAFase(fase: FasePomodoro) {
    this.fase.set(fase);
    this.restanteMs = this.duracionMs(fase);
    this.ahora.set(Date.now());
  }

  private restanteActualMs(): number {
    return this.finEn !== null ? Math.max(0, this.finEn - Date.now()) : this.restanteMs;
  }

  private duracionMs(fase: FasePomodoro): number {
    const c = this.config();
    const min = { trabajo: c.trabajo, corto: c.descansoCorto, largo: c.descansoLargo }[fase];
    return min * 60_000;
  }

  private leerConfig(): ConfigPomodoro {
    const base: ConfigPomodoro = { trabajo: 25, descansoCorto: 5, descansoLargo: 15, cadaLargo: 4, autoDescanso: true };
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) return { ...base, ...JSON.parse(raw) };
    } catch {
      /* ignorar */
    }
    return base;
  }
}
