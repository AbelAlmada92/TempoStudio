import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { SesionesService } from '../../services/sesiones.service';
import { PerfilService } from '../../services/perfil.service';
import { PiezasService } from '../../services/biblioteca/piezas.service';
import {
  evolucionTempo,
  minutosPorActividad,
  minutosPorDia,
  racha,
  resumir,
  sesionesEntre,
  variacion,
} from '../../services/estadisticas';
import { ESTADOS_PIEZA } from '../../models/biblioteca.model';
import {
  claveDia,
  diaSemana,
  diasEnMes,
  duracionTexto,
  inicioDia,
  inicioMes,
  inicioSemana,
  sumarDias,
} from '../../utils/fechas';

import { diasCortos, diasLargos, fecha, meses, t } from '../../i18n/i18n';
type Periodo = 'semana' | 'mes' | 'trimestre';

/** Semanas que muestra el mapa de calor. */
const SEMANAS_MAPA = 18;

/** 20/11 (o 11/20 en inglés). */
const dm = (d: Date) => fecha(d, { day: 'numeric', month: 'numeric' });

@Component({
  selector: 'app-estadisticas',
  templateUrl: './estadisticas.page.html',
  styleUrls: ['./estadisticas.page.scss'],
  standalone: false,
})
export class EstadisticasPage {
  private sesionesSrv = inject(SesionesService);
  private perfiles = inject(PerfilService);
  private piezasSrv = inject(PiezasService);

  readonly duracion = duracionTexto;
  readonly periodo = signal<Periodo>('semana');
  /** Desplazamiento del período: 0 = actual, -1 = anterior… */
  readonly desplazamiento = signal(0);
  readonly bloqueTempo = signal<string | null>(null);
  readonly verTabla = signal(false);

  private readonly hoy = inicioDia(new Date());

  /** Rango del período elegido [inicio, fin) y del período anterior (para comparar). */
  readonly rango = computed(() => {
    const k = this.desplazamiento();
    switch (this.periodo()) {
      case 'semana': {
        const ini = sumarDias(inicioSemana(this.hoy), 7 * k);
        return { ini, fin: sumarDias(ini, 7), antIni: sumarDias(ini, -7) };
      }
      case 'mes': {
        const base = inicioMes(this.hoy);
        const ini = new Date(base.getFullYear(), base.getMonth() + k, 1);
        const fin = new Date(ini.getFullYear(), ini.getMonth() + 1, 1);
        return { ini, fin, antIni: new Date(ini.getFullYear(), ini.getMonth() - 1, 1) };
      }
      case 'trimestre': {
        const fin = sumarDias(inicioSemana(this.hoy), 7 + 7 * 12 * k);
        const ini = sumarDias(fin, -7 * 12);
        return { ini, fin, antIni: sumarDias(ini, -7 * 12) };
      }
    }
  });

  /** Una sola consulta que cubre el período, el anterior, el mapa de calor y la evolución del tempo. */
  private readonly consulta = computed(() => {
    const r = this.rango();
    const desdeMapa = sumarDias(inicioSemana(this.hoy), -7 * (SEMANAS_MAPA - 1));
    const desde = new Date(Math.min(r.antIni.getTime(), desdeMapa.getTime(), sumarDias(this.hoy, -180).getTime()));
    return { desde: desde.getTime(), hasta: sumarDias(this.hoy, 1).getTime() };
  });

  private readonly sesiones$ = toObservable(this.consulta).pipe(switchMap(c => this.sesionesSrv.rango$(c.desde, c.hasta)));
  readonly sesiones = toSignal(this.sesiones$);
  readonly cargando = computed(() => this.sesiones() === undefined);
  private readonly todas = computed(() => this.sesiones() ?? []);
  readonly porDia = computed(() => minutosPorDia(this.todas()));

  readonly delPeriodo = computed(() => sesionesEntre(this.todas(), this.rango().ini, this.rango().fin));
  readonly resumen = computed(() => resumir(this.delPeriodo()));
  readonly resumenAnterior = computed(() => resumir(sesionesEntre(this.todas(), this.rango().antIni, this.rango().ini)));
  readonly cambio = computed(() => variacion(this.resumen().minutos, this.resumenAnterior().minutos));
  readonly racha = computed(() => racha(this.porDia(), this.hoy));

  readonly objetivoSemanal = computed(() => this.perfiles.perfil?.objetivoSemanalMin ?? 0);

  readonly titulo = computed(() => {
    const { ini, fin } = this.rango();
    const ult = sumarDias(fin, -1);
    switch (this.periodo()) {
      case 'semana':
        return this.desplazamiento() === 0 ? t('Esta semana') : `${dm(ini)} – ${dm(ult)}`;
      case 'mes':
        return `${meses()[ini.getMonth()]} ${ini.getFullYear()}`;
      case 'trimestre':
        return this.desplazamiento() === 0 ? t('Últimas 12 semanas') : `${dm(ini)} – ${dm(ult)}`;
    }
  });

  /** Barras del período: por día (semana, mes) o por semana (12 semanas). */
  readonly barras = computed(() => {
    const { ini, fin } = this.rango();
    const porDia = this.porDia();
    const etiquetas: string[] = [];
    const largas: string[] = [];
    const valores: number[] = [];
    let resaltar = -1;
    if (this.periodo() === 'trimestre') {
      for (let d = new Date(ini), i = 0; d < fin; d = sumarDias(d, 7), i++) {
        let m = 0;
        for (let j = 0; j < 7; j++) m += porDia.get(claveDia(sumarDias(d, j))) ?? 0;
        etiquetas.push(dm(d));
        largas.push(t('Semana del {fecha}', { fecha: dm(d) }));
        valores.push(Math.round(m));
        if (d <= this.hoy && this.hoy < sumarDias(d, 7)) resaltar = i;
      }
    } else {
      const cortos = diasCortos();
      const largos = diasLargos();
      for (let d = new Date(ini), i = 0; d < fin; d = sumarDias(d, 1), i++) {
        const semana = this.periodo() === 'semana';
        etiquetas.push(semana ? cortos[diaSemana(d)] : String(d.getDate()));
        largas.push(`${largos[diaSemana(d)]} ${dm(d)}`);
        valores.push(Math.round(porDia.get(claveDia(d)) ?? 0));
        if (d.getTime() === this.hoy.getTime()) resaltar = i;
      }
    }
    const obj = this.objetivoSemanal();
    const referencia = obj ? Math.round(this.periodo() === 'trimestre' ? obj : obj / 7) : null;
    return { etiquetas, largas, valores, resaltar, referencia };
  });

  readonly actividades = computed(() => minutosPorActividad(this.delPeriodo()));
  readonly actividadNombres = computed(() => this.actividades().map(a => a.nombre));
  readonly actividadMinutos = computed(() => this.actividades().map(a => Math.round(a.minutos)));
  readonly todasVacias = computed(() => this.todas().length === 0);

  readonly tempos = computed(() => evolucionTempo(this.todas()));
  readonly tempoElegido = computed(() => {
    const lista = this.tempos();
    return lista.find(t => t.titulo === this.bloqueTempo()) ?? (lista.length ? lista[0] : null);
  });
  readonly tempoGrafico = computed(() => {
    const t = this.tempoElegido();
    if (!t) return null;
    const etiquetas = t.puntos.map(p => {
      return dm(new Date(p.fecha));
    });
    const valores = t.puntos.map(p => p.bpm);
    const primero = valores[0];
    const ultimo = valores[valores.length - 1];
    return { etiquetas, valores, primero, ultimo, max: Math.max(...valores) };
  });

  /** Mapa de calor: SEMANAS_MAPA columnas × 7 días. */
  readonly mapa = computed(() => {
    const porDia = this.porDia();
    const inicio = sumarDias(inicioSemana(this.hoy), -7 * (SEMANAS_MAPA - 1));
    const max = Math.max(30, ...[...porDia.values()]);
    const celdas: { clave: string; texto: string; nivel: number; futuro: boolean; col: number; fila: number }[] = [];
    for (let i = 0; i < SEMANAS_MAPA * 7; i++) {
      // Orden por columnas: semana a semana, de lunes a domingo.
      const d = sumarDias(inicio, i);
      const m = porDia.get(claveDia(d)) ?? 0;
      celdas.push({
        clave: claveDia(d),
        texto: `${dm(d)}: ${m >= 1 ? duracionTexto(m) : t('sin práctica')}`,
        nivel: m < 1 ? 0 : Math.min(4, Math.ceil((m / max) * 4)),
        futuro: d > this.hoy,
        col: Math.floor(i / 7) + 2,
        fila: (i % 7) + 2,
      });
    }
    const cortos = meses('short');
    const etiquetasMes: { col: number; nombre: string }[] = [];
    for (let s = 0; s < SEMANAS_MAPA; s++) {
      const d = sumarDias(inicio, s * 7);
      if (s === 0 || d.getDate() <= 7) etiquetasMes.push({ col: s + 1, nombre: cortos[d.getMonth()] });
    }
    return { celdas, meses: etiquetasMes };
  });

  readonly repertorio = computed(() => {
    const piezas = this.piezasSrv.piezas() ?? [];
    return {
      total: piezas.length,
      estados: ESTADOS_PIEZA.map(e => ({ ...e, n: piezas.filter(p => p.estado === e.id).length })),
      enProgreso: piezas
        .filter(p => p.bpmObjetivo && p.estado !== 'dominada')
        .map(p => ({ titulo: p.titulo, actual: p.bpmActual ?? 0, objetivo: p.bpmObjetivo!, f: Math.min(1, (p.bpmActual ?? 0) / p.bpmObjetivo!) }))
        .sort((a, b) => b.f - a.f)
        .slice(0, 5),
    };
  });

  get diasSemana() {
    return diasCortos();
  }
  readonly semanasMapa = SEMANAS_MAPA;

  setPeriodo(ev: CustomEvent) {
    this.periodo.set(ev.detail.value as Periodo);
    this.desplazamiento.set(0);
  }

  mover(n: number) {
    this.desplazamiento.update(k => Math.min(0, k + n));
  }

  diasDelMes() {
    return diasEnMes(this.rango().ini);
  }
}
