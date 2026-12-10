import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { switchMap } from 'rxjs';
import { PerfilService } from '../../services/perfil.service';
import { RutinasService, minutosRutina, rutinaToca } from '../../services/rutinas.service';
import { SesionesService } from '../../services/sesiones.service';
import { SesionEnCursoService } from '../../services/sesion-en-curso.service';
import { PomodoroService } from '../../services/pomodoro.service';
import { Rutina, Sesion, SonidoAlarma } from '../../models/practica.model';
import {
  claveDia,
  diaSemana,
  diasEnMes,
  duracionTexto,
  inicioMes,
  inicioSemana,
  mismoDia,
  sumarDias,
} from '../../utils/fechas';

import { diasAbreviados, diasCortos, fecha, locale, meses, t } from '../../i18n/i18n';
type Modo = 'semana' | 'mes';

interface Celda {
  fecha: Date;
  clave: string;
  numero: number;
  fueraDeMes: boolean;
  esHoy: boolean;
  planificadas: number;
  minutos: number;
}


@Component({
  selector: 'app-practica',
  templateUrl: './practica.page.html',
  styleUrls: ['./practica.page.scss'],
  standalone: false,
})
export class PracticaPage {
  private router = inject(Router);
  private alerts = inject(AlertController);
  private sesionesSrv = inject(SesionesService);
  readonly rutinasSrv = inject(RutinasService);
  readonly sesionEnCurso = inject(SesionEnCursoService);
  readonly pomodoro = inject(PomodoroService);
  readonly perfil$ = inject(PerfilService).perfil$;

  get diasCortos() {
    return diasCortos();
  }
  readonly duracion = duracionTexto;
  readonly minutosRutina = minutosRutina;

  readonly modo = signal<Modo>('semana');
  readonly referencia = signal(new Date());
  readonly seleccionado = signal(new Date());
  configAbierta = false;

  readonly rutinas = computed(() => this.rutinasSrv.rutinas() ?? []);
  readonly cargandoRutinas = computed(() => this.rutinasSrv.rutinas() === undefined);

  /** Celdas visibles del calendario. */
  readonly celdas = computed<Celda[]>(() => {
    const ref = this.referencia();
    const hoy = new Date();
    const desde = this.modo() === 'semana' ? inicioSemana(ref) : inicioSemana(inicioMes(ref));
    const cantidad =
      this.modo() === 'semana' ? 7 : Math.ceil((diaSemana(inicioMes(ref)) + diasEnMes(ref)) / 7) * 7;
    const porDia = this.minutosPorDia();
    return Array.from({ length: cantidad }, (_, i) => {
      const fecha = sumarDias(desde, i);
      const clave = claveDia(fecha);
      return {
        fecha,
        clave,
        numero: fecha.getDate(),
        fueraDeMes: this.modo() === 'mes' && fecha.getMonth() !== ref.getMonth(),
        esHoy: mismoDia(fecha, hoy),
        planificadas: this.rutinas().filter(r => rutinaToca(r, fecha)).length,
        minutos: porDia[clave] ?? 0,
      };
    });
  });

  /** Rango [desde, hasta) del calendario visible, para pedir las sesiones. */
  private readonly rango = computed(() => {
    const ref = this.referencia();
    const desde = this.modo() === 'semana' ? inicioSemana(ref) : inicioSemana(inicioMes(ref));
    const dias = this.modo() === 'semana' ? 7 : 42;
    return { desde: desde.getTime(), hasta: sumarDias(desde, dias).getTime() };
  });

  readonly sesionesRango = toSignal(
    toObservable(this.rango).pipe(switchMap(r => this.sesionesSrv.rango$(r.desde, r.hasta))),
    { initialValue: [] as Sesion[] }
  );

  /** Sesiones de la semana actual (para el objetivo semanal). */
  readonly sesionesSemana = toSignal(
    this.sesionesSrv.rango$(inicioSemana(new Date()).getTime(), sumarDias(inicioSemana(new Date()), 7).getTime()),
    { initialValue: [] as Sesion[] }
  );

  readonly minutosSemana = computed(() => this.sesionesSemana().reduce((t, s) => t + s.segundos, 0) / 60);

  private readonly minutosPorDia = computed(() => {
    const mapa: Record<string, number> = {};
    for (const s of this.sesionesRango()) mapa[s.dia] = (mapa[s.dia] ?? 0) + s.segundos / 60;
    return mapa;
  });

  /** Máximo de minutos de un día visible (para la intensidad del color). */
  readonly maxMinutos = computed(() => Math.max(30, ...this.celdas().map(c => c.minutos)));

  readonly tituloPeriodo = computed(() => {
    const ref = this.referencia();
    if (this.modo() === 'mes') return `${meses()[ref.getMonth()]} ${ref.getFullYear()}`;
    const ini = inicioSemana(ref);
    const fin = sumarDias(ini, 6);
    // Rango con el formato del idioma ("7–13 de diciembre", "Nov 30 – Dec 6"…). Dentro de un mismo mes va
    // el nombre completo: en es-AR el abreviado sale como "07 – 13 de 12".
    const month = ini.getMonth() === fin.getMonth() ? 'long' : 'short';
    return new Intl.DateTimeFormat(locale(), { day: 'numeric', month }).formatRange(ini, fin);
  });

  readonly tituloDia = computed(() => {
    const d = this.seleccionado();
    const hoy = new Date();
    const n = fecha(d, { weekday: 'long', day: 'numeric', month: 'long' });
    const nombre = n.charAt(0).toLocaleUpperCase(locale()) + n.slice(1);
    if (mismoDia(d, hoy)) return `${t('Hoy')} · ${nombre}`;
    if (mismoDia(d, sumarDias(hoy, 1))) return `${t('Mañana')} · ${nombre}`;
    return nombre;
  });

  readonly rutinasDelDia = computed(() => this.rutinas().filter(r => rutinaToca(r, this.seleccionado())));
  readonly sesionesDelDia = computed(() => {
    const clave = claveDia(this.seleccionado());
    return this.sesionesRango().filter(s => s.dia === clave);
  });

  // ---------- Calendario ----------

  setModo(ev: CustomEvent) {
    this.modo.set(ev.detail.value as Modo);
    this.referencia.set(this.seleccionado());
  }

  mover(delta: number) {
    const ref = this.referencia();
    const nueva =
      this.modo() === 'semana' ? sumarDias(ref, 7 * delta) : new Date(ref.getFullYear(), ref.getMonth() + delta, 1);
    this.referencia.set(nueva);
    this.seleccionado.set(this.modo() === 'semana' ? inicioSemana(nueva) : nueva);
  }

  irAHoy() {
    this.referencia.set(new Date());
    this.seleccionado.set(new Date());
  }

  elegir(c: Celda) {
    this.seleccionado.set(c.fecha);
    if (c.fueraDeMes) this.referencia.set(c.fecha);
  }

  esSeleccionado(c: Celda) {
    return mismoDia(c.fecha, this.seleccionado());
  }

  /** Hasta 3 puntitos por día (uno por rutina planificada). */
  puntos(n: number): number[] {
    return Array.from({ length: Math.min(3, n) }, (_, i) => i);
  }

  intensidad(c: Celda): number {
    return c.minutos ? 0.25 + 0.75 * Math.min(1, c.minutos / this.maxMinutos()) : 0;
  }

  // ---------- Rutinas y sesiones ----------

  textoRutina(r: Rutina): string {
    if (r.tipo === 'diaria') return t('Todos los días');
    const abreviados = diasAbreviados();
    if (r.tipo === 'semanal') return r.dias.map(d => abreviados[d]).join(' · ') || t('Sin días');
    return r.dias.length ? t('Días {dias} de cada mes', { dias: r.dias.join(', ') }) : t('Sin días');
  }

  hora(ms: number): string {
    return fecha(ms, { hour: '2-digit', minute: '2-digit' });
  }

  editar(r: Rutina) {
    this.router.navigate(['/tabs/practica/rutina', r.id]);
  }

  nuevaRutina() {
    this.router.navigate(['/tabs/practica/rutina', 'nueva']);
  }

  /** Empieza una sesión (pregunta si usar pomodoro). */
  async empezar(rutina: Rutina | null) {
    if (this.sesionEnCurso.activa()) {
      const alerta = await this.alerts.create({
        header: t('Ya hay una sesión en curso'),
        message: t('Terminala o descartala antes de empezar otra.'),
        buttons: [
          { text: t('Cancelar'), role: 'cancel' },
          { text: t('Ver sesión'), handler: () => this.router.navigate(['/tabs/practica/sesion']) },
        ],
      });
      return alerta.present();
    }
    const c = this.pomodoro.config();
    const alerta = await this.alerts.create({
      header: rutina ? rutina.nombre : t('Práctica libre'),
      message: rutina ? `${rutina.bloques.length} bloques · ${duracionTexto(minutosRutina(rutina))}` : 'Cronometrá tu práctica sin bloques fijos.',
      inputs: [
        {
          type: 'checkbox',
          label: `Usar pomodoro (${c.trabajo}/${c.descansoCorto} min)`,
          value: 'pomodoro',
          checked: this.usarPomodoro(),
        },
      ],
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        {
          text: t('Empezar'),
          handler: (valores: string[]) => {
            const usar = valores.includes('pomodoro');
            this.setUsarPomodoro(usar);
            this.sesionEnCurso.iniciar(rutina, usar);
            this.router.navigate(['/tabs/practica/sesion']);
          },
        },
      ],
    });
    await alerta.present();
  }

  /** Preferencia "usar pomodoro" (queda marcada por defecto al empezar una sesión). */
  readonly usarPomodoro = signal(leerUsarPomodoro());

  setUsarPomodoro(v: boolean) {
    this.usarPomodoro.set(v);
    try {
      localStorage.setItem('ts-usar-pomodoro', v ? '1' : '0');
    } catch {
      /* sin almacenamiento */
    }
  }

  nombreAlarma(id: SonidoAlarma) {
    return t({ marimba: 'marimba', campana: 'campana', digital: 'despertador', gong: 'gong', ninguno: 'sin sonido' }[id]);
  }

}

function leerUsarPomodoro(): boolean {
  try {
    return localStorage.getItem('ts-usar-pomodoro') === '1';
  } catch {
    return false;
  }
}
