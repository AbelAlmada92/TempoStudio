import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Rutina, Sesion } from '../models/practica.model';
import { claveDia } from '../utils/fechas';
import { AvisosService } from './avisos.service';
import { MetronomoService } from './audio/metronomo.service';
import { PomodoroService } from './pomodoro.service';
import { SesionesService } from './sesiones.service';
import { PiezasService } from './biblioteca/piezas.service';

import { t } from '../i18n/i18n';
export interface BloqueActivo {
  titulo: string;
  /** 0 = sin tiempo planificado (práctica libre) */
  minutos: number;
  bpmObjetivo: number | null;
  notas: string;
  /** Tiempo practicado en este bloque (ms), sin contar el tramo que está corriendo */
  ms: number;
  bpm: number | null;
  usoMetronomo: boolean;
  avisado: boolean;
}

export interface EstadoSesion {
  inicio: number;
  rutinaId: string | null;
  rutinaNombre: string;
  /** Pieza de la biblioteca que se está practicando (fase 4) */
  piezaId?: string | null;
  bloques: BloqueActivo[];
  actual: number;
  /** Momento en que arrancó el tramo actual; null = en pausa */
  corriendoDesde: number | null;
  usarPomodoro: boolean;
  terminada: boolean;
  fin: number | null;
  /** Pomodoros completados (se fija al terminar, porque el pomodoro se reinicia) */
  pomodoros?: number;
  /** Para recuperar la sesión si se recarga la app */
  guardadoEn?: number;
}

/**
 * Sesión de práctica en curso (una sola a la vez).
 * Vive en un servicio raíz: sigue corriendo aunque cambies de pestaña.
 * Mide el tiempo efectivo de práctica: no cuenta pausas ni descansos del pomodoro.
 */
@Injectable({ providedIn: 'root' })
export class SesionEnCursoService {
  private sesiones = inject(SesionesService);
  private metronomo = inject(MetronomoService);
  private pomodoro = inject(PomodoroService);
  private avisos = inject(AvisosService);
  private piezas = inject(PiezasService);
  private readonly storageKey = 'ts-sesion-en-curso';

  readonly estado = signal<EstadoSesion | null>(this.restaurar());
  private readonly ahora = signal(Date.now());
  private timer?: ReturnType<typeof setInterval>;
  private ultimoGuardado = 0;

  readonly activa = computed(() => !!this.estado() && !this.estado()!.terminada);
  readonly corriendo = computed(() => this.estado()?.corriendoDesde != null);
  readonly bloqueActual = computed(() => {
    const e = this.estado();
    return e ? e.bloques[e.actual] : null;
  });

  /** Tiempo total practicado (s). */
  readonly totalSeg = computed(() => {
    const e = this.estado();
    if (!e) return 0;
    return (e.bloques.reduce((t, b) => t + b.ms, 0) + this.tramo(e)) / 1000;
  });

  /** Tiempo practicado en el bloque actual (s). */
  readonly bloqueSeg = computed(() => {
    const e = this.estado();
    if (!e) return 0;
    return (e.bloques[e.actual].ms + this.tramo(e)) / 1000;
  });

  /** Segundos que faltan del bloque actual (negativo = tiempo extra). */
  readonly restanteBloqueSeg = computed(() => {
    const b = this.bloqueActual();
    return b && b.minutos ? b.minutos * 60 - this.bloqueSeg() : null;
  });

  readonly minutosPlan = computed(() => this.estado()?.bloques.reduce((t, b) => t + b.minutos, 0) ?? 0);

  constructor() {
    if (this.estado()) this.arrancarTimer();

    // Si el metrónomo suena durante un bloque, guardamos el BPM al cerrarlo (evolución del tempo).
    effect(() => {
      if (this.metronomo.sonando() && this.corriendo()) this.marcarUsoMetronomo();
    });

    // Integración con el pomodoro: al terminar un pomodoro la sesión se pausa (el descanso no cuenta).
    this.pomodoro.finDeFase.subscribe(fase => {
      const e = this.estado();
      if (!e?.usarPomodoro || e.terminada) return;
      if (fase === 'trabajo') this.pausar();
    });
  }

  // ---------- Ciclo de vida ----------

  /** Empieza una sesión a partir de una rutina, o práctica libre si `rutina` es null. */
  iniciar(rutina: Rutina | null, usarPomodoro: boolean, piezaId: string | null = null) {
    const bloques: BloqueActivo[] = (rutina?.bloques.length ? rutina.bloques : [null]).map(b => ({
      titulo: b?.titulo ?? t('Práctica libre'),
      minutos: b?.minutos ?? 0,
      bpmObjetivo: b?.bpmObjetivo ?? null,
      notas: b?.notas ?? '',
      ms: 0,
      bpm: null,
      usoMetronomo: false,
      avisado: false,
    }));
    const ahora = Date.now();
    this.estado.set({
      inicio: ahora,
      rutinaId: rutina?.id ?? null,
      rutinaNombre: rutina?.nombre ?? t('Práctica libre'),
      piezaId,
      bloques,
      actual: 0,
      corriendoDesde: ahora,
      usarPomodoro,
      terminada: false,
      fin: null,
    });
    this.prepararMetronomo();
    if (usarPomodoro) {
      this.pomodoro.reiniciar();
      this.pomodoro.iniciar();
    }
    this.arrancarTimer();
    this.guardarLocal();
  }

  pausar() {
    const e = this.estado();
    if (!e || e.corriendoDesde == null) return;
    this.consolidar();
    this.estado.update(s => s && { ...s, corriendoDesde: null });
    this.metronomo.detener();
    if (e.usarPomodoro && this.pomodoro.fase() === 'trabajo') this.pomodoro.pausar();
    this.guardarLocal();
  }

  reanudar() {
    const e = this.estado();
    if (!e || e.terminada || e.corriendoDesde != null) return;
    this.estado.update(s => s && { ...s, corriendoDesde: Date.now() });
    if (e.usarPomodoro) {
      // Si estaba en un descanso, volver a practicar lo da por terminado.
      if (this.pomodoro.esDescanso()) this.pomodoro.saltar();
      this.pomodoro.iniciar();
    }
    this.guardarLocal();
  }

  /** Activa el pomodoro en una sesión que empezó sin él. */
  activarPomodoro() {
    const e = this.estado();
    if (!e || e.terminada || e.usarPomodoro) return;
    this.estado.update(s => s && { ...s, usarPomodoro: true });
    this.pomodoro.reiniciar();
    if (e.corriendoDesde != null) this.pomodoro.iniciar();
    this.guardarLocal();
  }

  alternar() {
    return this.corriendo() ? this.pausar() : this.reanudar();
  }

  irABloque(i: number) {
    const e = this.estado();
    if (!e || i < 0 || i >= e.bloques.length || i === e.actual) return;
    const seguia = e.corriendoDesde != null;
    this.consolidar();
    this.estado.update(s => s && { ...s, actual: i, corriendoDesde: seguia ? Date.now() : null });
    this.prepararMetronomo();
    this.guardarLocal();
  }

  siguiente() {
    const e = this.estado();
    if (e) this.irABloque(e.actual + 1);
  }

  /** Cierra la sesión (queda pendiente de guardar o descartar). */
  terminar() {
    if (!this.estado()) return;
    this.consolidar();
    const pomodoros = this.estado()?.usarPomodoro ? this.pomodoro.completados() : 0;
    this.estado.update(s => s && { ...s, corriendoDesde: null, terminada: true, fin: Date.now(), pomodoros });
    this.metronomo.detener();
    if (this.estado()?.usarPomodoro) this.pomodoro.reiniciar();
    this.guardarLocal();
  }

  /** Arma la sesión a guardar en Firestore. */
  resumen(notas = ''): Sesion | null {
    const e = this.estado();
    if (!e) return null;
    return {
      inicio: e.inicio,
      fin: e.fin ?? Date.now(),
      dia: claveDia(new Date(e.inicio)),
      segundos: Math.round(e.bloques.reduce((t, b) => t + b.ms, 0) / 1000),
      rutinaId: e.rutinaId,
      rutinaNombre: e.rutinaNombre,
      piezaId: e.piezaId ?? null,
      bloques: e.bloques.map(b => ({
        titulo: b.titulo,
        minutosPlan: b.minutos,
        segundos: Math.round(b.ms / 1000),
        bpmObjetivo: b.bpmObjetivo,
        bpm: b.bpm,
      })),
      pomodoros: e.terminada ? e.pomodoros ?? 0 : e.usarPomodoro ? this.pomodoro.completados() : 0,
      notas: notas.trim(),
    };
  }

  async guardar(notas: string) {
    const s = this.resumen(notas);
    if (!s) return;
    await this.sesiones.guardar(s);
    if (s.piezaId) {
      const bpm = [...s.bloques].reverse().find(b => b.bpm)?.bpm ?? null;
      await this.piezas.registrarPractica(s.piezaId, s.segundos, bpm).catch(e => console.warn(e));
    }
    this.limpiar();
  }

  descartar() {
    this.metronomo.detener();
    if (this.estado()?.usarPomodoro) this.pomodoro.reiniciar();
    this.limpiar();
  }

  // ---------- Internos ----------

  /** Pasa el tramo que está corriendo al acumulado del bloque actual. */
  private consolidar() {
    const ahora = Date.now();
    this.estado.update(s => {
      if (!s) return s;
      const bloques = s.bloques.map((b, i) => {
        if (i !== s.actual) return b;
        const ms = b.ms + (s.corriendoDesde != null ? ahora - s.corriendoDesde : 0);
        const bpm = b.usoMetronomo ? this.metronomo.bpm() : b.bpm;
        return { ...b, ms, bpm };
      });
      return { ...s, bloques, corriendoDesde: s.corriendoDesde != null ? ahora : null };
    });
  }

  private tramo(e: EstadoSesion): number {
    return e.corriendoDesde != null ? Math.max(0, this.ahora() - e.corriendoDesde) : 0;
  }

  private marcarUsoMetronomo() {
    const e = this.estado();
    if (!e || e.bloques[e.actual].usoMetronomo) return;
    this.estado.update(s => s && {
      ...s,
      bloques: s.bloques.map((b, i) => (i === s.actual ? { ...b, usoMetronomo: true } : b)),
    });
  }

  /** Al entrar a un bloque con BPM objetivo, el metrónomo queda listo en ese tempo. */
  private prepararMetronomo() {
    const b = this.bloqueActual();
    if (b?.bpmObjetivo) this.metronomo.setBpm(b.bpmObjetivo);
  }

  private arrancarTimer() {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 250);
  }

  private tick() {
    const e = this.estado();
    if (!e) {
      clearInterval(this.timer);
      return;
    }
    this.ahora.set(Date.now());

    // Aviso al cumplir el tiempo planificado del bloque.
    const restante = this.restanteBloqueSeg();
    const b = e.bloques[e.actual];
    if (restante !== null && restante <= 0 && !b.avisado && e.corriendoDesde != null) {
      this.avisos.sonar(1);
      this.estado.update(s => s && {
        ...s,
        bloques: s.bloques.map((x, i) => (i === s.actual ? { ...x, avisado: true } : x)),
      });
    }

    if (Date.now() - this.ultimoGuardado > 5000) this.guardarLocal();
  }

  private limpiar() {
    clearInterval(this.timer);
    this.estado.set(null);
    try {
      localStorage.removeItem(this.storageKey);
    } catch {
      /* ignorar */
    }
  }

  private guardarLocal() {
    this.ultimoGuardado = Date.now();
    const e = this.estado();
    try {
      if (e) localStorage.setItem(this.storageKey, JSON.stringify({ ...e, guardadoEn: Date.now() }));
    } catch {
      /* sin almacenamiento */
    }
  }

  /** Si la app se cerró con una sesión abierta, la recupera en pausa. */
  private restaurar(): EstadoSesion | null {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return null;
      const e = JSON.parse(raw) as EstadoSesion;
      if (e.corriendoDesde != null && e.guardadoEn) {
        e.bloques[e.actual].ms += Math.max(0, e.guardadoEn - e.corriendoDesde);
      }
      e.corriendoDesde = null;
      return e;
    } catch {
      return null;
    }
  }
}
