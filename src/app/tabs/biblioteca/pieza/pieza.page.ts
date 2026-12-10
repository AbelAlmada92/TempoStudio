import { Component, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { AlertController, NavController } from '@ionic/angular';
import { map } from 'rxjs';
import { PiezasService, nuevoId } from '../../../services/biblioteca/piezas.service';
import { ArchivosLocalesService, tamanoTexto } from '../../../services/biblioteca/archivos-locales.service';
import { busquedasExternas, tipoDeUrl } from '../../../services/biblioteca/itunes.service';
import { MetronomoService, BPM_MAX, BPM_MIN } from '../../../services/audio/metronomo.service';
import { SesionEnCursoService } from '../../../services/sesion-en-curso.service';
import { NotificationService } from '../../../services/notification.service';
import {
  ESTADOS_PIEZA,
  EnlacePieza,
  EstadoPieza,
  Pieza,
  PdfPieza,
  TIPOS_ENLACE,
  TIPOS_PIEZA,
  TipoPieza,
} from '../../../models/biblioteca.model';
import { Rutina } from '../../../models/practica.model';
import { duracionTexto, reloj } from '../../../utils/fechas';

import { t } from '../../../i18n/i18n';
const PDF_MAX_MB = 25;

/**
 * Módulo de práctica de una obra o canción: estado, tempo, enlaces, PDFs y notas.
 * Los cambios se guardan solos (con una pequeña demora en los campos de texto).
 */
@Component({
  selector: 'app-pieza',
  templateUrl: './pieza.page.html',
  styleUrls: ['./pieza.page.scss'],
  standalone: false,
})
export class PiezaPage implements OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private nav = inject(NavController);
  private alerts = inject(AlertController);
  private piezasSrv = inject(PiezasService);
  private archivos = inject(ArchivosLocalesService);
  private metronomo = inject(MetronomoService);
  private sesion = inject(SesionEnCursoService);
  private notify = inject(NotificationService);

  readonly estados = ESTADOS_PIEZA;
  readonly tipos = TIPOS_PIEZA;
  readonly tiposEnlace = TIPOS_ENLACE;
  readonly tamano = tamanoTexto;
  readonly reloj = reloj;
  readonly duracion = duracionTexto;
  readonly pdfMaxMb = PDF_MAX_MB;

  private readonly id = toSignal(this.route.paramMap.pipe(map(p => p.get('id'))));
  readonly cargando = computed(() => this.piezasSrv.piezas() === undefined);
  private readonly remota = computed(() => (this.piezasSrv.piezas() ?? []).find(p => p.id === this.id()) ?? null);

  /** Copia local que se edita en pantalla. */
  readonly p = signal<Pieza | null>(null);
  readonly guardado = signal<'ok' | 'guardando' | 'error'>('ok');
  readonly sonando = signal(false);
  readonly pdfDisponible = signal<Record<string, boolean>>({});

  readonly busquedas = computed(() => {
    const p = this.p();
    return p ? busquedasExternas(p.titulo, p.artista) : [];
  });

  private pendientes: Partial<Pieza> = {};
  private demora?: ReturnType<typeof setTimeout>;
  private audio?: HTMLAudioElement;

  constructor() {
    // Toma los datos de Firestore; si hay cambios sin guardar, no los pisa.
    effect(() => {
      const r = this.remota();
      if (!r) return;
      untracked(() => {
        const local = this.p();
        if (!local || r.id !== local.id) {
          this.p.set(structuredClone(r));
          this.revisarPdfs(r.pdfs);
        } else if (!Object.keys(this.pendientes).length) {
          this.p.set(structuredClone(r));
        }
      });
    });
  }

  ngOnDestroy() {
    this.guardarYa();
    this.audio?.pause();
  }

  // ---------- Guardado ----------

  /** Cambia campos de la pieza. `inmediato` = guardar ya (botones); si no, espera 800 ms (texto). */
  cambiar(cambios: Partial<Pieza>, inmediato = true) {
    this.p.update(p => p && { ...p, ...cambios });
    this.pendientes = { ...this.pendientes, ...cambios };
    clearTimeout(this.demora);
    if (inmediato) this.guardarYa();
    else this.demora = setTimeout(() => this.guardarYa(), 800);
  }

  private async guardarYa() {
    clearTimeout(this.demora);
    const id = this.p()?.id;
    const cambios = this.pendientes;
    if (!id || !Object.keys(cambios).length) return;
    this.pendientes = {};
    this.guardado.set('guardando');
    try {
      await this.piezasSrv.actualizar(id, cambios);
      if (!Object.keys(this.pendientes).length) this.guardado.set('ok');
    } catch (e) {
      console.error(e);
      this.pendientes = { ...cambios, ...this.pendientes };
      this.guardado.set('error');
      this.notify.error('No se pudieron guardar los cambios.');
    }
  }

  texto(campo: 'titulo' | 'artista' | 'tonalidad' | 'notas', ev: CustomEvent) {
    const v = String(ev.detail.value ?? '');
    if (campo === 'titulo' && !v.trim()) return;
    this.cambiar({ [campo]: v }, false);
  }

  setEstado(e: EstadoPieza) {
    const antes = this.p()?.estado;
    this.cambiar({ estado: e });
    if (e === 'dominada' && antes !== 'dominada') this.notify.ok('¡Felicitaciones! Una pieza más dominada');
  }

  setTipo(ev: CustomEvent) {
    this.cambiar({ tipo: ev.detail.value as TipoPieza });
  }

  // ---------- Tempo ----------

  sumarBpm(campo: 'bpmActual' | 'bpmObjetivo', delta: number) {
    const p = this.p();
    if (!p) return;
    const base = p[campo] ?? (campo === 'bpmActual' ? p.bpmObjetivo ?? 80 : p.bpmActual ?? 100);
    const v = Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(base + delta)));
    this.cambiar({ [campo]: v }, false);
  }

  avance(): number | null {
    const p = this.p();
    if (!p?.bpmObjetivo) return null;
    return Math.min(1, (p.bpmActual ?? 0) / p.bpmObjetivo);
  }

  /** Abre el metrónomo con el tempo de trabajo de la pieza. */
  practicarConMetronomo() {
    const p = this.p();
    if (!p) return;
    const bpm = p.bpmActual ?? p.bpmObjetivo;
    if (bpm) this.metronomo.setBpm(bpm);
    this.router.navigate(['/tabs/metronomo']);
  }

  /** Empieza una sesión vinculada a la pieza (suma tiempo y tempo al guardarla). */
  async empezarSesion() {
    const p = this.p();
    if (!p?.id) return;
    if (this.sesion.activa()) {
      const a = await this.alerts.create({
        header: t('Ya hay una sesión en curso'),
        message: t('Terminala o descartala antes de empezar otra.'),
        buttons: [
          { text: t('Cancelar'), role: 'cancel' },
          { text: t('Ver sesión'), handler: () => this.router.navigate(['/tabs/practica/sesion']) },
        ],
      });
      return a.present();
    }
    const rutina: Rutina = {
      nombre: p.titulo,
      tipo: 'diaria',
      dias: [],
      activa: true,
      bloques: [{ id: 'pieza', titulo: p.titulo, minutos: 0, bpmObjetivo: p.bpmActual ?? p.bpmObjetivo ?? null, notas: '' }],
    };
    let usarPomodoro = false;
    try {
      usarPomodoro = localStorage.getItem('ts-usar-pomodoro') === '1';
    } catch {
      /* ignorar */
    }
    this.sesion.iniciar(rutina, usarPomodoro, p.id);
    this.router.navigate(['/tabs/practica/sesion']);
  }

  // ---------- Fragmento ----------

  escuchar() {
    const p = this.p();
    if (!p?.preview) return;
    if (this.sonando()) {
      this.audio?.pause();
      this.sonando.set(false);
      return;
    }
    this.audio = new Audio(p.preview);
    this.audio.onended = () => this.sonando.set(false);
    this.audio.play().then(
      () => this.sonando.set(true),
      () => this.notify.error('No se pudo reproducir el fragmento.')
    );
  }

  // ---------- Enlaces ----------

  iconoEnlace(e: EnlacePieza) {
    return TIPOS_ENLACE.find(t => t.id === e.tipo)?.icon ?? 'link-outline';
  }

  dominio(url: string) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  }

  abrirUrl(url: string) {
    window.open(url, '_blank', 'noopener');
  }

  async agregarEnlace(sugerido?: { titulo: string; url: string }) {
    const alerta = await this.alerts.create({
      header: t('Agregar enlace'),
      message: t('Un video, audio, partitura o tablatura de referencia.'),
      inputs: [
        { name: 'url', type: 'url', placeholder: t('https://…'), value: sugerido?.url ?? '' },
        { name: 'titulo', placeholder: t('Nombre (ej.: Clase en YouTube)'), value: sugerido?.titulo ?? '', attributes: { maxlength: 80 } },
      ],
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        {
          text: t('Agregar'),
          handler: (v: { url: string; titulo: string }) => {
            const url = normalizarUrl(v.url);
            if (!url) {
              this.notify.error('Pegá un enlace válido (empieza con https://).');
              return false;
            }
            const enlace: EnlacePieza = {
              id: nuevoId(),
              url,
              titulo: v.titulo.trim() || this.dominio(url),
              tipo: tipoDeUrl(url),
            };
            this.cambiar({ enlaces: [...(this.p()?.enlaces ?? []), enlace] });
            return true;
          },
        },
      ],
    });
    await alerta.present();
  }

  async quitarEnlace(e: EnlacePieza) {
    const ok = await this.confirmar(t('Quitar enlace'), t('¿Quitar "{titulo}"?', { titulo: e.titulo }), t('Quitar'));
    if (ok) this.cambiar({ enlaces: (this.p()?.enlaces ?? []).filter(x => x.id !== e.id) });
  }

  // ---------- PDFs ----------

  elegirPdf(input: HTMLInputElement) {
    input.value = '';
    input.click();
  }

  async adjuntarPdf(ev: Event) {
    const archivo = (ev.target as HTMLInputElement).files?.[0];
    if (!archivo) return;
    if (archivo.type !== 'application/pdf' && !archivo.name.toLowerCase().endsWith('.pdf')) {
      this.notify.error('Elegí un archivo PDF.');
      return;
    }
    if (archivo.size > PDF_MAX_MB * 1024 * 1024) {
      this.notify.error(t('El PDF supera los {mb} MB.', { mb: PDF_MAX_MB }));
      return;
    }
    const pdf: PdfPieza = { id: `pdf-${nuevoId()}`, nombre: archivo.name, bytes: archivo.size, agregadoEn: Date.now() };
    try {
      await this.archivos.guardar(pdf.id, archivo);
      this.pdfDisponible.update(m => ({ ...m, [pdf.id]: true }));
      this.cambiar({ pdfs: [...(this.p()?.pdfs ?? []), pdf] });
      this.notify.ok('PDF adjuntado.');
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo guardar el PDF en el dispositivo.');
    }
  }

  async abrirPdf(pdf: PdfPieza) {
    const blob = await this.archivos.obtener(pdf.id);
    if (!blob) {
      this.notify.info('Este PDF se adjuntó en otro dispositivo y no está guardado acá.');
      return;
    }
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    const ventana = window.open(url, '_blank');
    if (!ventana) {
      // Ventanas emergentes bloqueadas: lo descargamos.
      const a = document.createElement('a');
      a.href = url;
      a.download = pdf.nombre;
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async quitarPdf(pdf: PdfPieza) {
    const ok = await this.confirmar(t('Quitar PDF'), t('¿Quitar "{nombre}"? Se borra de este dispositivo.', { nombre: pdf.nombre }), t('Quitar'));
    if (!ok) return;
    this.cambiar({ pdfs: (this.p()?.pdfs ?? []).filter(x => x.id !== pdf.id) });
    this.archivos.eliminar(pdf.id).catch(() => undefined);
  }

  private async revisarPdfs(pdfs: PdfPieza[]) {
    const m: Record<string, boolean> = {};
    for (const f of pdfs) m[f.id] = await this.archivos.existe(f.id).catch(() => false);
    this.pdfDisponible.set(m);
  }

  // ---------- Eliminar ----------

  async eliminar() {
    const p = this.p();
    if (!p) return;
    let borrado;
    try {
      this.pendientes = {};
      borrado = await this.piezasSrv.eliminar(p);
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo eliminar la pieza.');
      return;
    }
    this.nav.navigateBack('/tabs/biblioteca');
    if (await this.notify.conDeshacer(t('"{titulo}" eliminada.', { titulo: p.titulo }))) {
      try {
        await borrado.deshacer();
        this.notify.ok('Pieza recuperada.');
      } catch {
        this.notify.error('No se pudo recuperar la pieza.');
      }
    } else {
      await borrado.confirmar();
    }
  }

  private async confirmar(header: string, message: string, texto: string): Promise<boolean> {
    const a = await this.alerts.create({
      header,
      message,
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        { text: texto, role: 'confirm', cssClass: 'alert-danger' },
      ],
    });
    await a.present();
    const { role } = await a.onDidDismiss();
    return role === 'confirm';
  }
}

function normalizarUrl(v: string): string | null {
  const t = (v ?? '').trim();
  if (!t) return null;
  const conProtocolo = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(conProtocolo);
    return u.hostname.includes('.') ? u.toString() : null;
  } catch {
    return null;
  }
}
