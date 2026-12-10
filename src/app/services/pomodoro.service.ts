import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { ConfigPomodoro, FasePomodoro } from '../models/practica.model';
import { AvisosService } from './avisos.service';
import { AudioContextService } from './audio/audio-context.service';

import { t } from '../i18n/i18n';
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
  private audio = inject(AudioContextService);
  private readonly storageKey = 'ts-pomodoro';

  readonly config = signal<ConfigPomodoro>(this.leerConfig());
  readonly fase = signal<FasePomodoro>('trabajo');
  readonly corriendo = signal(false);
  /** Pomodoros de práctica completados desde el último reinicio. */
  readonly completados = signal(0);
  private readonly ahora = signal(Date.now());

  /** Emite cada vez que termina una fase (la fase que terminó). */
  readonly finDeFase = new Subject<FasePomodoro>();
  /** Emite cuando una fase termina por tiempo (no al saltarla): dispara la alarma visible. */
  readonly alarma = new Subject<{ termino: FasePomodoro; siguiente: FasePomodoro; autoIniciada: boolean }>();
  /** Emite cuando falta 1 minuto para terminar la fase (si `avisoPrevio`). */
  readonly previo = new Subject<FasePomodoro>();
  private avisoPrevioDado = false;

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
    // Señal de comienzo solo si la fase arranca desde cero (no al reanudar una pausa).
    if (this.config().sonidoInicio && this.restanteMs >= this.duracionMs(this.fase()) - 500) {
      this.audio.inicio(this.fase() === 'trabajo', this.config().volumenAlarma).catch(() => undefined);
    }
    this.finEn = Date.now() + this.restanteMs;
    this.corriendo.set(true);
    this.timer = setInterval(() => this.tick(), 250);
    this.avisos.programar(
      ID_NOTIFICACION,
      this.fase() === 'trabajo' ? t('¡Pomodoro terminado!') : t('¡Se terminó el descanso!'),
      this.fase() === 'trabajo' ? t('Tomate un descanso.') : t('Volvé a practicar.'),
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
    if (this.finEn === null) return;
    const restante = this.finEn - Date.now();
    if (restante <= 0) {
      this.terminarFase(true);
    } else if (
      this.config().avisoPrevio &&
      !this.avisoPrevioDado &&
      restante <= 60_000 &&
      this.duracionMs(this.fase()) > 120_000
    ) {
      this.avisoPrevioDado = true;
      this.audio.pip(this.config().volumenAlarma).catch(() => undefined);
      this.previo.next(this.fase());
    }
  }

  /** Suena la alarma configurada (también se usa para probarla desde los ajustes). */
  async sonarAlarma(final: boolean, tipo = this.config().alarma): Promise<number> {
    if (tipo === 'ninguno') return 0;
    return this.audio.alarma(tipo, this.config().volumenAlarma, final);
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
    if (conAviso) {
      this.sonarAlarma(termino === 'trabajo').catch(() => undefined);
      this.avisos.vibrar();
    }
    this.finDeFase.next(termino);

    // El descanso puede arrancar solo; la vuelta a practicar la decide el usuario.
    const auto = seguia && siguiente !== 'trabajo' && this.config().autoDescanso;
    if (auto) this.iniciar();
    if (conAviso) this.alarma.next({ termino, siguiente, autoIniciada: auto });
  }

  private irAFase(fase: FasePomodoro) {
    this.avisoPrevioDado = false;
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
    const base: ConfigPomodoro = {
      trabajo: 25,
      descansoCorto: 5,
      descansoLargo: 15,
      cadaLargo: 4,
      autoDescanso: true,
      alarma: 'marimba',
      volumenAlarma: 0.8,
      insistir: true,
      sonidoInicio: true,
      avisoPrevio: false,
    };
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) return { ...base, ...JSON.parse(raw) };
    } catch {
      /* ignorar */
    }
    return base;
  }
}
