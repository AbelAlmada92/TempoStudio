import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, ModalController } from '@ionic/angular';
import { PiezasService } from '../../services/biblioteca/piezas.service';
import { NotificationService } from '../../services/notification.service';
import { ESTADOS_PIEZA, EstadoPieza, Pieza, TIPOS_PIEZA } from '../../models/biblioteca.model';
import { BuscarCancionComponent } from './buscar-cancion/buscar-cancion.component';

import { t } from '../../i18n/i18n';
type Filtro = EstadoPieza | 'todas';

@Component({
  selector: 'app-biblioteca',
  templateUrl: './biblioteca.page.html',
  styleUrls: ['./biblioteca.page.scss'],
  standalone: false,
})
export class BibliotecaPage {
  private piezasSrv = inject(PiezasService);
  private router = inject(Router);
  private modals = inject(ModalController);
  private alerts = inject(AlertController);
  private notify = inject(NotificationService);

  readonly estados = ESTADOS_PIEZA;
  readonly filtro = signal<Filtro>('todas');
  readonly texto = signal('');

  readonly cargando = computed(() => this.piezasSrv.piezas() === undefined);
  readonly todas = computed(() => this.piezasSrv.piezas() ?? []);

  readonly cuenta = computed(() => {
    const c: Record<string, number | undefined> = { todas: this.todas().length };
    for (const p of this.todas()) c[p.estado] = (c[p.estado] ?? 0) + 1;
    return c;
  });

  readonly visibles = computed(() => {
    const f = this.filtro();
    const q = normalizar(this.texto());
    return this.todas().filter(
      p => (f === 'todas' || p.estado === f) && (!q || normalizar(`${p.titulo} ${p.artista} ${p.genero ?? ''}`).includes(q))
    );
  });

  estado(id: EstadoPieza) {
    return ESTADOS_PIEZA.find(e => e.id === id)!;
  }

  iconoTipo(p: Pieza) {
    return TIPOS_PIEZA.find(t => t.id === p.tipo)?.icon ?? 'musical-notes-outline';
  }

  /** Avance de tempo (bpmActual / bpmObjetivo), 0..1, o null si no hay objetivo. */
  avance(p: Pieza): number | null {
    if (!p.bpmObjetivo) return null;
    return Math.min(1, (p.bpmActual ?? 0) / p.bpmObjetivo);
  }

  abrir(p: Pieza) {
    this.router.navigate(['/tabs/biblioteca/pieza', p.id]);
  }

  async buscar() {
    const modal = await this.modals.create({ component: BuscarCancionComponent });
    await modal.present();
    const { data } = await modal.onWillDismiss<string>();
    if (data) this.router.navigate(['/tabs/biblioteca/pieza', data]);
  }

  /** Alta manual (obras, ejercicios o canciones que no aparecen en la búsqueda). */
  async agregarManual() {
    const alerta = await this.alerts.create({
      header: t('Nueva pieza'),
      message: t('Obra, canción o ejercicio. Después podés sumar enlaces, PDFs y notas.'),
      inputs: [
        { name: 'titulo', placeholder: t('Título (ej.: Estudio Op. 60 n.º 1)'), attributes: { maxlength: 120 } },
        { name: 'artista', placeholder: t('Autor o artista (opcional)'), attributes: { maxlength: 120 } },
      ],
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        {
          text: t('Crear'),
          handler: (v: { titulo: string; artista: string }) => {
            if (!v.titulo?.trim()) {
              this.notify.error('Poné un título.');
              return false;
            }
            this.crear(this.piezasSrv.nueva(v.titulo, v.artista));
            return true;
          },
        },
      ],
    });
    await alerta.present();
  }

  private async crear(p: Pieza) {
    try {
      const id = await this.piezasSrv.crear(p);
      this.router.navigate(['/tabs/biblioteca/pieza', id]);
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo crear la pieza. Revisá tu conexión e intentá de nuevo.');
    }
  }

  setFiltro(f: Filtro) {
    this.filtro.set(f);
  }

  setTexto(ev: CustomEvent) {
    this.texto.set(String(ev.detail.value ?? ''));
  }
}

function normalizar(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}
