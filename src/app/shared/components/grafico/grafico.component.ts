import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  Plugin,
  PointElement,
  Tooltip,
} from 'chart.js';

import { numero } from '../../../i18n/i18n';

Chart.register(BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Filler);

export type TipoGrafico = 'barras' | 'barrasH' | 'linea';

/**
 * Gráfico de UNA serie (Chart.js) con el color de acento de la app.
 * - Barras finas con la punta redondeada, grilla tenue, tooltip al pasar el dedo/mouse.
 * - `referencia` dibuja una línea punteada (ej.: objetivo diario) con su etiqueta.
 * Se redibuja al cambiar los datos o el tema.
 */
@Component({
  selector: 'app-grafico',
  standalone: false,
  template: `<div class="wrap" [style.height.px]="alto"><canvas #lienzo role="img" [attr.aria-label]="descripcion"></canvas></div>`,
  styles: `
    .wrap {
      position: relative;
      width: 100%;
    }
  `,
})
export class GraficoComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('lienzo') lienzo!: ElementRef<HTMLCanvasElement>;
  @Input() tipo: TipoGrafico = 'barras';
  @Input() etiquetas: string[] = [];
  /** Etiquetas largas para el tooltip (si no, usa `etiquetas`). */
  @Input() etiquetasTooltip: string[] | null = null;
  @Input() valores: number[] = [];
  @Input() sufijo = '';
  @Input() decimales = 0;
  @Input() referencia: number | null = null;
  @Input() referenciaTexto = '';
  @Input() alto = 200;
  @Input() descripcion = '';
  /** Barra a resaltar (ej.: hoy). */
  @Input() resaltar = -1;

  private chart?: Chart;
  private observador?: MutationObserver;

  ngAfterViewInit() {
    this.dibujar();
    // Cambio claro/oscuro o de acento: redibujar con los colores nuevos.
    this.observador = new MutationObserver(() => this.dibujar());
    this.observador.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
  }

  ngOnChanges() {
    if (this.lienzo) this.dibujar();
  }

  ngOnDestroy() {
    this.observador?.disconnect();
    this.chart?.destroy();
  }

  private dibujar() {
    this.chart?.destroy();
    const css = getComputedStyle(document.documentElement);
    const color = (v: string, d: string) => css.getPropertyValue(v).trim() || d;
    const acento = color('--ion-color-primary', '#7c5cff');
    const tenue = color('--app-muted', '#888');
    const borde = color('--app-border', 'rgba(0,0,0,0.08)');
    const texto = color('--ion-text-color', '#111');
    const superficie = color('--ion-card-background', color('--ion-background-color', '#fff'));
    const horizontal = this.tipo === 'barrasH';
    const fmt = (v: number) => `${numero(v, this.decimales)}${this.sufijo}`;
    const tooltips = this.etiquetasTooltip ?? this.etiquetas;
    const referencia = this.referencia;
    const referenciaTexto = this.referenciaTexto;

    const lineaReferencia: Plugin = {
      id: 'referencia',
      afterDatasetsDraw: c => {
        if (referencia == null) return;
        const escala = horizontal ? c.scales['x'] : c.scales['y'];
        const pos = escala.getPixelForValue(referencia);
        const { left, right, top, bottom } = c.chartArea;
        const ctx = c.ctx;
        ctx.save();
        ctx.strokeStyle = texto;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(pos, top);
          ctx.lineTo(pos, bottom);
        } else {
          ctx.moveTo(left, pos);
          ctx.lineTo(right, pos);
        }
        ctx.stroke();
        if (referenciaTexto) {
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = texto;
          ctx.font = '600 11px Inter, system-ui, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(referenciaTexto, horizontal ? right : right, horizontal ? top + 10 : pos - 5);
        }
        ctx.restore();
      },
    };

    const esLinea = this.tipo === 'linea';
    const fondos = this.valores.map((_, i) => (this.resaltar >= 0 && i !== this.resaltar ? mezclar(acento, 0.55) : acento));

    const config: ChartConfiguration = {
      type: esLinea ? 'line' : 'bar',
      data: {
        labels: this.etiquetas,
        datasets: [
          esLinea
            ? {
                data: this.valores,
                borderColor: acento,
                backgroundColor: mezclar(acento, 0.12),
                borderWidth: 2,
                // Con muchos puntos, la línea sola se lee mejor; el punto aparece al pasar por encima.
                pointRadius: this.valores.length > 24 ? 0 : 4,
                pointHoverRadius: 6,
                pointBackgroundColor: acento,
                pointBorderColor: superficie,
                pointBorderWidth: 2,
                fill: true,
                tension: 0.25,
              }
            : {
                data: this.valores,
                backgroundColor: fondos,
                borderRadius: horizontal
                  ? { topRight: 4, bottomRight: 4, topLeft: 0, bottomLeft: 0 }
                  : { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 },
                borderSkipped: horizontal ? 'left' : 'bottom',
                maxBarThickness: horizontal ? 18 : 22,
                categoryPercentage: 0.75,
                barPercentage: 0.9,
              },
        ],
      },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: referencia != null && !horizontal ? 14 : 4 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: texto,
            titleColor: superficie,
            bodyColor: superficie,
            displayColors: false,
            padding: 10,
            cornerRadius: 10,
            callbacks: {
              title: items => tooltips[items[0]?.dataIndex ?? 0] ?? '',
              label: item => fmt(Number(horizontal ? item.parsed.x : item.parsed.y)),
            },
          },
        },
        scales: {
          [horizontal ? 'y' : 'x']: {
            grid: { display: false },
            border: { color: borde },
            ticks: { color: tenue, font: { size: 11 }, autoSkip: true, maxRotation: 0 },
          },
          [horizontal ? 'x' : 'y']: {
            beginAtZero: !esLinea,
            grace: '8%',
            grid: { color: borde },
            border: { display: false },
            ticks: {
              color: tenue,
              font: { size: 11 },
              maxTicksLimit: 5,
              precision: this.decimales,
              callback: v => fmt(Number(v)),
            },
            // Sin datos (todo en cero) mostramos una escala razonable en vez de 0–1.
            suggestedMax: referencia != null ? referencia * 1.1 : Math.max(...this.valores, 0) === 0 ? 30 : undefined,
          },
        },
      },
      plugins: [lineaReferencia],
    };
    this.chart = new Chart(this.lienzo.nativeElement, config);
  }
}

/** Color con transparencia (acepta #rrggbb o rgb()). */
function mezclar(color: string, alfa: number): string {
  const hex = color.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`;
  }
  return color;
}
