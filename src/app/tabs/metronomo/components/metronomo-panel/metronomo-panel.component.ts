import { Component, HostListener, inject } from '@angular/core';
import {
  BPM_MAX,
  BPM_MIN,
  MetronomoService,
  NivelAcento,
  Sonido,
  Subdivision,
  TAP_MINIMO,
} from '../../../../services/audio/metronomo.service';
import { vibrar } from '../../../../services/haptica';

@Component({
  selector: 'app-metronomo-panel',
  templateUrl: './metronomo-panel.component.html',
  styleUrls: ['./metronomo-panel.component.scss'],
  standalone: false,
})
export class MetronomoPanelComponent {
  readonly m = inject(MetronomoService);
  readonly vibrar = vibrar;
  readonly bpmMin = BPM_MIN;
  readonly bpmMax = BPM_MAX;
  readonly tapMinimo = TAP_MINIMO;
  readonly tapPuntos = Array.from({ length: TAP_MINIMO }, (_, i) => i);

  readonly pulsosOpciones = Array.from({ length: 12 }, (_, i) => i + 1);
  readonly subdivisiones: { id: Subdivision; nombre: string; simbolo: string }[] = [
    { id: 1, nombre: 'Negras', simbolo: '♩' },
    { id: 2, nombre: 'Corcheas', simbolo: '♫' },
    { id: 3, nombre: 'Tresillos', simbolo: '3' },
    { id: 4, nombre: 'Semicorcheas', simbolo: '♬' },
  ];
  readonly sonidos: { id: Sonido; nombre: string }[] = [
    { id: 'clic', nombre: 'Clic' },
    { id: 'madera', nombre: 'Madera' },
    { id: 'digital', nombre: 'Digital' },
  ];
  readonly nombresAcento: Record<NivelAcento, string> = {
    fuerte: 'acentuado',
    normal: 'normal',
    suave: 'suave',
    silencio: 'en silencio',
  };

  private repetir?: ReturnType<typeof setInterval>;
  private demora?: ReturnType<typeof setTimeout>;

  /** Espacio = play/stop (si no se está escribiendo en un campo). */
  @HostListener('document:keydown', ['$event'])
  onKey(ev: KeyboardEvent) {
    const tag = (ev.target as HTMLElement)?.tagName;
    if (['INPUT', 'TEXTAREA', 'ION-INPUT', 'ION-SELECT'].includes(tag)) return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      this.m.alternar();
    } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') {
      this.m.sumarBpm(1);
    } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') {
      this.m.sumarBpm(-1);
    } else if (ev.key.toLowerCase() === 't') {
      this.m.tap();
    }
  }

  /** Mantener apretado − / + cambia el tempo de forma continua. */
  empezarRepetir(delta: number) {
    this.m.sumarBpm(delta);
    this.pararRepetir();
    this.demora = setTimeout(() => {
      this.repetir = setInterval(() => this.m.sumarBpm(delta), 70);
    }, 400);
  }

  pararRepetir() {
    clearTimeout(this.demora);
    clearInterval(this.repetir);
  }

  onRango(ev: CustomEvent) {
    this.m.setBpm(Number(ev.detail.value));
  }

  onPulsos(ev: CustomEvent) {
    this.m.setPulsos(Number(ev.detail.value));
  }

  onFigura(ev: CustomEvent) {
    this.m.actualizar({ figura: Number(ev.detail.value) as 4 | 8 });
  }

  onSonido(ev: CustomEvent) {
    this.m.actualizar({ sonido: ev.detail.value as Sonido });
  }

  onVolumen(ev: CustomEvent) {
    this.m.actualizar({ volumen: Number(ev.detail.value) / 100 });
  }

  onEntrenadorActivo(ev: CustomEvent) {
    this.m.setEntrenador({ activo: ev.detail.checked });
  }

  onEntrenadorNumero(campo: 'cadaCompases' | 'incremento' | 'bpmMax', valor: unknown) {
    const n = Math.round(Number(valor));
    if (!Number.isFinite(n) || n <= 0) return;
    const limites = { cadaCompases: [1, 32], incremento: [1, 20], bpmMax: [BPM_MIN, BPM_MAX] }[campo];
    this.m.setEntrenador({ [campo]: Math.min(limites[1], Math.max(limites[0], n)) });
  }

  pulsoActivo(i: number): boolean {
    const p = this.m.pulso();
    return !!p && p.beat === i;
  }

  ngOnDestroy() {
    this.pararRepetir();
  }
}
