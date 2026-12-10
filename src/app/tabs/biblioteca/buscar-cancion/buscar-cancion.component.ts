import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { ItunesService } from '../../../services/biblioteca/itunes.service';
import { PiezasService } from '../../../services/biblioteca/piezas.service';
import { NotificationService } from '../../../services/notification.service';
import { ResultadoCancion } from '../../../models/biblioteca.model';
import { reloj } from '../../../utils/fechas';

import { t } from '../../../i18n/i18n';
/** Buscador de canciones (iTunes) con fragmento de 30 s para escuchar antes de agregar. */
@Component({
  selector: 'app-buscar-cancion',
  templateUrl: './buscar-cancion.component.html',
  styleUrls: ['./buscar-cancion.component.scss'],
  standalone: false,
})
export class BuscarCancionComponent implements OnDestroy {
  private modalCtrl = inject(ModalController);
  private itunes = inject(ItunesService);
  private piezas = inject(PiezasService);
  private notify = inject(NotificationService);

  readonly reloj = reloj;
  readonly termino = signal('');
  readonly resultados = signal<ResultadoCancion[]>([]);
  readonly buscando = signal(false);
  readonly error = signal<string | null>(null);
  readonly sonando = signal<number | null>(null);
  readonly agregando = signal<number | null>(null);
  /** itunesId → id de la pieza creada en esta búsqueda */
  private readonly agregadas = signal<Record<number, string>>({});

  /** Canciones que ya están en la biblioteca (por itunesId). */
  private readonly enBiblioteca = computed(() => {
    const m: Record<number, string> = { ...this.agregadas() };
    for (const p of this.piezas.piezas() ?? []) if (p.itunesId && p.id) m[p.itunesId] = p.id;
    return m;
  });

  readonly sugerencias = ['Bach', 'Spinetta', 'The Beatles', 'Bossa nova', 'Paco de Lucía', 'Metallica'];

  private audio?: HTMLAudioElement;
  private ultimaBusqueda = 0;

  idEnBiblioteca(r: ResultadoCancion): string | undefined {
    return this.enBiblioteca()[r.itunesId];
  }

  onInput(ev: CustomEvent) {
    this.buscar(String(ev.detail.value ?? ''));
  }

  async buscar(t: string) {
    this.termino.set(t);
    this.error.set(null);
    if (t.trim().length < 2) {
      this.resultados.set([]);
      return;
    }
    const n = ++this.ultimaBusqueda;
    this.buscando.set(true);
    try {
      const r = await this.itunes.buscar(t);
      if (n === this.ultimaBusqueda) this.resultados.set(r);
    } catch (e) {
      console.error(e);
      if (n === this.ultimaBusqueda) this.error.set('No pudimos buscar. Revisá tu conexión a internet.');
    } finally {
      if (n === this.ultimaBusqueda) this.buscando.set(false);
    }
  }

  escuchar(r: ResultadoCancion) {
    if (!r.preview) return;
    if (this.sonando() === r.itunesId) {
      this.pararAudio();
      return;
    }
    this.pararAudio();
    this.audio = new Audio(r.preview);
    this.audio.volume = 0.8;
    this.audio.onended = () => this.sonando.set(null);
    this.audio.play().catch(() => this.sonando.set(null));
    this.sonando.set(r.itunesId);
  }

  async agregar(r: ResultadoCancion) {
    if (this.agregando() || this.idEnBiblioteca(r)) return;
    this.agregando.set(r.itunesId);
    try {
      const id = await this.piezas.crear(this.piezas.desdeItunes(r));
      this.agregadas.update(a => ({ ...a, [r.itunesId]: id }));
      this.notify.ok(t('"{titulo}" se agregó a tu biblioteca.', { titulo: r.titulo }));
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo agregar. ¿Iniciaste sesión y tenés conexión?');
    } finally {
      this.agregando.set(null);
    }
  }

  ver(r: ResultadoCancion) {
    this.pararAudio();
    this.modalCtrl.dismiss(this.idEnBiblioteca(r));
  }

  cerrar() {
    this.pararAudio();
    this.modalCtrl.dismiss();
  }

  ngOnDestroy() {
    this.pararAudio();
  }

  private pararAudio() {
    this.audio?.pause();
    this.audio = undefined;
    this.sonando.set(null);
  }
}
