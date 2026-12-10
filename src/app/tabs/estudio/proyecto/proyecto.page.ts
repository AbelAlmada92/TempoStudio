import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ActionSheetController, AlertController, NavController } from '@ionic/angular';
import { exportarArchivo } from '../../../services/estudio/exportar-archivo';
import { vibrar } from '../../../services/haptica';
import { MotorEstudioService, Toma, audible } from '../../../services/estudio/motor-estudio.service';
import { ProyectosEstudioService } from '../../../services/estudio/proyectos-estudio.service';
import { ESTILOS_BATERIA, INSTRUMENTOS_BATERIA, adaptarPasos, patronDeEstilo } from '../../../services/estudio/bateria';
import { NotificationService } from '../../../services/notification.service';
import { nuevoId } from '../../../services/biblioteca/piezas.service';
import { FormatoMezcla, InstrumentoBateria, PasoBateria, PistaEstudio, ProyectoEstudio } from '../../../models/estudio.model';

import { t } from '../../../i18n/i18n';
const COLORES = ['#7c5cff', '#ff7a45', '#22b07d', '#2f8cff', '#e5487d', '#f5b400', '#14b8c4', '#9b6b4f'];

/** Presets de tono para la hoja de ajustes de pista. */
const PRESETS_TONO = [
  { nombre: 'Octava abajo (bajo)', semitonos: -12, graves: true },
  { nombre: 'Cuarta abajo', semitonos: -5, graves: false },
  { nombre: 'Original', semitonos: 0, graves: false },
  { nombre: 'Octava arriba', semitonos: 12, graves: false },
];

/** Editor multipista: transporte, pistas grabadas, batería y exportación. */
@Component({
  selector: 'app-proyecto',
  templateUrl: './proyecto.page.html',
  styleUrls: ['./proyecto.page.scss'],
  standalone: false,
})
export class ProyectoPage implements OnInit {
  private route = inject(ActivatedRoute);
  private nav = inject(NavController);
  private alerts = inject(AlertController);
  private sheets = inject(ActionSheetController);
  private notify = inject(NotificationService);
  private proyectos = inject(ProyectosEstudioService);
  readonly motor = inject(MotorEstudioService);

  readonly instrumentos = INSTRUMENTOS_BATERIA;
  readonly estilos = ESTILOS_BATERIA;
  readonly presetsTono = PRESETS_TONO;

  readonly p = signal<ProyectoEstudio | null>(null);
  readonly cargando = signal(true);
  /** Donde arranca la reproducción/grabación cuando está detenido (s). */
  readonly cursor = signal(0);
  readonly editarRitmo = signal(false);
  readonly pistaAbierta = signal<string | null>(null);
  readonly exportando = signal<number | null>(null);
  readonly tonoPendiente = signal<{ semitonos: number; graves: boolean } | null>(null);

  readonly duracion = computed(() => {
    const p = this.p();
    return p ? this.motor.duracionTotal(p) : 0;
  });

  /** Posición visible: la del motor mientras suena, el cursor si está detenido. */
  readonly pos = computed(() => (this.motor.activo() ? Math.max(0, this.motor.posicion()) : this.cursor()));
  readonly enCuenta = computed(() => this.motor.estado() === 'grabando' && this.motor.posicion() < this.cursor());

  readonly compasPulso = computed(() => {
    const p = this.p();
    if (!p) return '';
    const pulso = 60 / p.bpm;
    const k = Math.floor(this.pos() / pulso + 1e-6);
    return `${Math.floor(k / p.pulsos) + 1}.${(k % p.pulsos) + 1}`;
  });

  /** Paso de la batería que está sonando (para resaltarlo en la grilla). */
  readonly pasoActual = computed(() => {
    const p = this.p();
    if (!p || !this.motor.activo() || this.motor.posicion() < 0) return -1;
    return Math.floor(this.motor.posicion() / (60 / p.bpm / 4)) % p.bateria.pasos;
  });

  readonly marcasCompas = computed(() => {
    const p = this.p();
    if (!p) return [];
    const dc = this.motor.duracionCompas(p);
    const total = this.duracion();
    const n = Math.floor(total / dc);
    const cada = n > 32 ? 8 : n > 16 ? 4 : n > 8 ? 2 : 1;
    const marcas: { pct: number; n: number }[] = [];
    for (let i = 0; i <= n; i += cada) marcas.push({ pct: ((i * dc) / total) * 100, n: i + 1 });
    return marcas;
  });

  private guardarTimer?: ReturnType<typeof setTimeout>;

  /** Se carga en ngOnInit (no en ionViewWillEnter) para que funcione también al abrir el enlace directo. */
  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    const p = id ? await this.proyectos.obtener(id) : undefined;
    this.cargando.set(false);
    if (!p) return;
    this.p.set(p);
    this.motor.usarProyecto(p);
    this.motor.preparar(p).catch(e => console.error(e));
  }

  /** Al volver a la página (desde otra pestaña), retoma el proyecto en el motor. */
  ionViewWillEnter() {
    const p = this.p();
    if (p) this.motor.usarProyecto(p);
  }

  ionViewWillLeave() {
    this.motor.detener();
    this.motor.liberarMicrofono();
    this.guardarYa();
  }

  // ---------- Cambios y guardado ----------

  private cambiar(fn: (p: ProyectoEstudio) => ProyectoEstudio, mezclaEnVivo = true) {
    const actual = this.p();
    if (!actual) return;
    const nuevo = fn(structuredClone(actual));
    this.p.set(nuevo);
    this.motor.usarProyecto(nuevo);
    if (mezclaEnVivo) this.motor.actualizarMezcla();
    clearTimeout(this.guardarTimer);
    this.guardarTimer = setTimeout(() => this.guardarYa(), 600);
  }

  private guardarYa() {
    clearTimeout(this.guardarTimer);
    const p = this.p();
    if (p) this.proyectos.guardar(p).catch(e => {
      console.error(e);
      this.notify.error('No se pudo guardar el proyecto en el dispositivo.');
    });
  }

  async renombrarProyecto() {
    const p = this.p();
    if (!p) return;
    const nombre = await this.pedirTexto(t('Nombre del proyecto'), p.nombre);
    if (nombre) this.cambiar(x => ({ ...x, nombre }));
  }

  // ---------- Transporte ----------

  async alternarPlay() {
    vibrar();
    if (this.motor.estado() === 'grabando') return this.terminarToma();
    if (this.motor.activo()) {
      this.cursor.set(Math.max(0, this.motor.posicion()));
      return this.motor.detener();
    }
    if (this.cursor() >= this.duracion() - 0.05) this.cursor.set(0);
    await this.motor.reproducir(this.cursor(), () => undefined);
  }

  alInicio() {
    const sonaba = this.motor.estado() === 'reproduciendo';
    this.motor.detener();
    this.cursor.set(0);
    if (sonaba) this.motor.reproducir(0);
  }

  /** Tocar la regla o una pista mueve el cursor. */
  buscar(ev: MouseEvent, elemento: HTMLElement) {
    if (this.motor.estado() === 'grabando') return;
    // El click que cierra un arrastre de la onda no mueve el cursor.
    if (this.recienArrastrada) {
      this.recienArrastrada = false;
      return;
    }
    const r = elemento.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
    const seg = f * this.duracion();
    const sonaba = this.motor.estado() === 'reproduciendo';
    this.motor.detener();
    this.cursor.set(seg);
    if (sonaba) this.motor.reproducir(seg);
  }

  setBpm(delta: number) {
    if (this.motor.activo()) return;
    this.cambiar(p => ({ ...p, bpm: Math.min(300, Math.max(30, p.bpm + delta)) }));
  }

  setPulsos(ev: CustomEvent) {
    const pulsos = Number(ev.detail.value);
    this.cambiar(p => ({ ...p, pulsos, bateria: adaptarPasos(p.bateria, pulsos * 4) }));
  }

  setCompases(delta: number) {
    this.cambiar(p => ({ ...p, compases: Math.min(200, Math.max(1, p.compases + delta)) }));
  }

  alternarOpcion(campo: 'clicAlGrabar' | 'cuentaPrevia') {
    this.cambiar(p => ({ ...p, [campo]: !p[campo] }), false);
  }

  setLatencia(ev: CustomEvent) {
    this.cambiar(p => ({ ...p, latenciaMs: Number(ev.detail.value) }), false);
  }

  // ---------- Grabación ----------

  readonly calibrando = signal(false);

  /** Mide la latencia con el parlante y el micrófono, y la guarda en el proyecto. */
  async calibrar() {
    if (this.calibrando() || this.motor.estado() === 'grabando') return;
    this.calibrando.set(true);
    try {
      const ms = await this.motor.calibrarLatencia();
      if (ms == null) {
        this.notify.error('No se escucharon bien los clics. Sacate los auriculares, subí el volumen y probá en un lugar más silencioso.');
        return;
      }
      const valor = Math.min(400, Math.max(0, ms));
      this.cambiar(p => ({ ...p, latenciaMs: valor }), false);
      this.notify.ok(t('Latencia medida: {n} ms.', { n: valor }));
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo usar el micrófono para medir la latencia.');
    } finally {
      this.calibrando.set(false);
    }
  }

  async grabar() {
    vibrar(true);
    if (this.motor.estado() === 'grabando') return this.terminarToma();
    try {
      await this.motor.prepararMicrofono();
    } catch (e) {
      console.error(e);
      this.notify.error('No pudimos usar el micrófono. Revisá los permisos del navegador o del teléfono.');
      return;
    }
    await this.motor.grabar(this.cursor());
  }

  async terminarToma() {
    const toma = await this.motor.terminarGrabacion();
    if (!toma) {
      this.notify.info('La toma fue muy corta y no se guardó.');
      return;
    }
    this.agregarPista(toma, t('Pista {n}', { n: (this.p()?.pistas.length ?? 0) + 1 }));
    this.notify.ok('¡Toma guardada!');
  }

  private agregarPista(t: Toma, nombre: string) {
    this.cambiar(p => {
      const pista: PistaEstudio = {
        id: nuevoId(),
        nombre,
        color: COLORES[p.pistas.length % COLORES.length],
        audioId: t.audioId,
        inicioSeg: t.inicioSeg,
        duracionSeg: t.duracionSeg,
        volumen: 1,
        pan: 0,
        mute: false,
        solo: false,
        semitonos: 0,
        graves: false,
        picos: t.picos,
      };
      return { ...p, pistas: [...p.pistas, pista] };
    });
  }

  elegirArchivo(input: HTMLInputElement) {
    input.value = '';
    input.click();
  }

  async importar(ev: Event) {
    const archivo = (ev.target as HTMLInputElement).files?.[0];
    if (!archivo) return;
    try {
      const toma = await this.motor.importar(archivo, this.cursor());
      this.agregarPista(toma, archivo.name.replace(/\.[^.]+$/, '').slice(0, 40));
      this.notify.ok('Audio importado.');
    } catch (e) {
      console.error(e);
      this.notify.error(
        (e as Error)?.message === 'largo' ? 'El audio dura más de 10 minutos.' : 'No se pudo leer ese archivo de audio.'
      );
    }
  }

  // ---------- Pistas ----------

  haySolo = computed(() => this.p()?.pistas.some(x => x.solo) ?? false);

  esAudible(x: PistaEstudio) {
    return audible(x, this.haySolo());
  }

  cambiarPista(id: string, cambios: Partial<PistaEstudio>) {
    this.cambiar(p => ({ ...p, pistas: p.pistas.map(x => (x.id === id ? { ...x, ...cambios } : x)) }));
  }

  rango(id: string, campo: 'volumen' | 'pan', ev: CustomEvent) {
    this.cambiarPista(id, { [campo]: Number(ev.detail.value) });
  }

  pistaDeSheet = computed(() => this.p()?.pistas.find(x => x.id === this.pistaAbierta()) ?? null);

  abrirPista(x: PistaEstudio) {
    this.pistaAbierta.set(x.id);
    this.tonoPendiente.set({ semitonos: x.semitonos, graves: x.graves });
  }

  cerrarPista() {
    this.pistaAbierta.set(null);
    this.tonoPendiente.set(null);
  }

  setTonoPendiente(c: Partial<{ semitonos: number; graves: boolean }>) {
    this.tonoPendiente.update(t => t && { ...t, ...c });
  }

  /** Aplica la transposición: se calcula una vez (puede tardar unos segundos) y queda guardada. */
  private tonoCancelado = false;

  async aplicarTono() {
    const x = this.pistaDeSheet();
    const tono = this.tonoPendiente();
    if (!x || !tono) return;
    const sonaba = this.motor.activo();
    this.motor.detener();
    this.tonoCancelado = false;
    const actualizada = { ...x, ...tono };
    const buf = await this.motor.buffer(actualizada);
    if (!buf) {
      if (this.tonoCancelado) this.notify.ok('Cambio de tono cancelado.');
      else this.notify.error('No se pudo cambiar el tono de esta pista.');
      return;
    }
    this.cambiarPista(x.id, tono);
    this.notify.ok(
      tono.semitonos
        ? t('Tono cambiado {n} semitonos.', { n: `${tono.semitonos > 0 ? '+' : ''}${tono.semitonos}` })
        : t('Tono original.')
    );
    if (sonaba) this.motor.reproducir(this.cursor());
  }

  cancelarTono() {
    this.tonoCancelado = true;
    this.motor.cancelarTono();
  }

  nudge(x: PistaEstudio, ms: number) {
    this.cambiarPista(x.id, { inicioSeg: Math.max(0, x.inicioSeg + ms / 1000) });
  }

  async renombrarPista(x: PistaEstudio) {
    const nombre = await this.pedirTexto(t('Nombre de la pista'), x.nombre);
    if (nombre) this.cambiarPista(x.id, { nombre });
  }

  /** Saca la pista al instante; la grabación se borra recién si no se toca "Deshacer". */
  async eliminarPista(x: PistaEstudio) {
    const indice = this.p()?.pistas.findIndex(y => y.id === x.id) ?? -1;
    if (indice < 0) return;
    this.motor.detener();
    this.cerrarPista();
    this.proyectos.protegerAudio(x.audioId, true);
    this.cambiar(p => ({ ...p, pistas: p.pistas.filter(y => y.id !== x.id) }));

    const deshacer = await this.notify.conDeshacer(t('Pista "{nombre}" eliminada.', { nombre: x.nombre }));
    this.proyectos.protegerAudio(x.audioId, false);
    if (deshacer && this.p()) {
      this.cambiar(p => {
        const pistas = [...p.pistas];
        pistas.splice(Math.min(indice, pistas.length), 0, x);
        return { ...p, pistas };
      });
      return;
    }
    if (!deshacer) this.proyectos.borrarAudios(x.audioId);
  }

  /** Barras de la forma de onda (posicionadas en el ancho total del proyecto). */
  estiloOnda(x: PistaEstudio) {
    const d = this.duracion() || 1;
    const a = this.arrastre();
    const inicio = a?.id === x.id ? a.inicio : x.inicioSeg;
    return { left: `${(inicio / d) * 100}%`, width: `${(x.duracionSeg / d) * 100}%` };
  }

  // ---------- Arrastrar la onda para mover la pista ----------

  /** Pista que se está arrastrando y dónde quedaría (solo visual hasta soltar). */
  readonly arrastre = signal<{ id: string; inicio: number } | null>(null);
  private recienArrastrada = false;

  arrastrarOnda(ev: PointerEvent, x: PistaEstudio, carril: HTMLElement) {
    if (this.motor.estado() === 'grabando' || ev.button > 0) return;
    const ancho = carril.getBoundingClientRect().width || 1;
    const x0 = ev.clientX;
    const inicio0 = x.inicioSeg;
    const d = this.duracion() || 1;
    let movio = false;
    const el = ev.currentTarget as Element;
    try {
      el.setPointerCapture?.(ev.pointerId); // sigue el dedo aunque salga de la onda
    } catch {
      /* sin captura igual funciona mientras el dedo esté encima */
    }

    const mover = (e: PointerEvent) => {
      const dx = e.clientX - x0;
      if (!movio && Math.abs(dx) < 4) return; // un toque sin mover sigue siendo "ir a este punto"
      movio = true;
      // Pasos de 10 ms: suficiente precisión y evita valores con muchos decimales.
      const inicio = Math.max(0, Math.round((inicio0 + (dx / ancho) * d) * 100) / 100);
      this.arrastre.set({ id: x.id, inicio });
    };
    const soltar = () => {
      el.removeEventListener('pointermove', mover as EventListener);
      el.removeEventListener('pointerup', soltar);
      el.removeEventListener('pointercancel', soltar);
      const a = this.arrastre();
      this.arrastre.set(null);
      if (movio && a) {
        this.recienArrastrada = true;
        setTimeout(() => (this.recienArrastrada = false), 300);
        if (a.inicio !== inicio0) {
          const sonaba = this.motor.estado() === 'reproduciendo';
          if (sonaba) this.motor.detener();
          this.cambiarPista(x.id, { inicioSeg: a.inicio });
          if (sonaba) this.motor.reproducir(this.cursor());
        }
      }
    };
    el.addEventListener('pointermove', mover as EventListener);
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', soltar);
  }

  textoTono(s: number) {
    if (!s) return 'Tono original';
    if (s === -12) return t('8va abajo');
    if (s === 12) return t('8va arriba');
    return `${s > 0 ? '+' : ''}${s} st`;
  }

  // ---------- Batería ----------

  setBateria(cambios: Partial<ProyectoEstudio['bateria']>) {
    this.cambiar(p => ({ ...p, bateria: { ...p.bateria, ...cambios } }));
  }

  setEstilo(ev: CustomEvent) {
    const id = String(ev.detail.value);
    const e = ESTILOS_BATERIA.find(x => x.id === id);
    if (!e) return;
    const patron = patronDeEstilo(id);
    this.cambiar(p => ({
      ...p,
      // El vals cambia el compás a 3/4 (y los demás a 4/4).
      pulsos: e.pulsos,
      bateria: { ...p.bateria, estilo: id, activa: true, ...patron },
    }));
  }

  /** Apagado → golpe → suave → apagado. */
  alternarPaso(inst: InstrumentoBateria, i: number) {
    this.cambiar(p => {
      const fila = [...p.bateria.notas[inst]];
      const v = fila[i];
      fila[i] = (v === 0 ? 1 : v === 1 ? 0.5 : 0) as PasoBateria;
      return { ...p, bateria: { ...p.bateria, estilo: 'personalizado', notas: { ...p.bateria.notas, [inst]: fila } } };
    }, false);
  }

  limpiarRitmo() {
    this.cambiar(p => {
      const notas = { ...p.bateria.notas };
      for (const i of INSTRUMENTOS_BATERIA) notas[i.id] = notas[i.id].map(() => 0 as PasoBateria);
      return { ...p, bateria: { ...p.bateria, estilo: 'personalizado', notas } };
    }, false);
  }

  pasosIdx = computed(() => Array.from({ length: this.p()?.bateria.pasos ?? 16 }, (_, i) => i));

  // ---------- Exportar ----------

  async exportar() {
    const p = this.p();
    if (!p) return;
    if (!p.pistas.length && !p.bateria.activa) {
      this.notify.info('Grabá una pista o activá la batería para poder exportar.');
      return;
    }
    const sheet = await this.sheets.create({
      header: t('Descargar la mezcla'),
      subHeader: t('Incluye las pistas audibles y la batería (el clic no se exporta).'),
      buttons: [
        { text: t('MP3 (liviano, para compartir)'), icon: 'musical-note-outline', data: 'mp3' },
        { text: t('WAV (sin pérdida, para editar)'), icon: 'document-outline', data: 'wav' },
        { text: t('Cancelar'), role: 'cancel', icon: 'close' },
      ],
    });
    await sheet.present();
    const { data } = await sheet.onDidDismiss<FormatoMezcla>();
    if (!data) return;

    this.motor.detener();
    this.exportando.set(0);
    try {
      const blob = await this.motor.mezclar(p, data, f => this.exportando.set(f));
      const res = await exportarArchivo(blob, `${nombreArchivo(p.nombre)}.${data}`, t('Mezcla de {nombre}', { nombre: p.nombre }));
      if (res === 'descargado') this.notify.ok('Mezcla descargada.');
      else if (res === 'compartido') this.notify.ok('Mezcla lista.');
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo exportar la mezcla.');
    } finally {
      this.exportando.set(null);
    }
  }

  // ---------- Utilidades ----------

  reloj(seg: number): string {
    const s = Math.max(0, seg);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
  }

  private async pedirTexto(header: string, valor: string): Promise<string | null> {
    const a = await this.alerts.create({
      header,
      inputs: [{ name: 'v', value: valor, attributes: { maxlength: 60 } }],
      buttons: [{ text: t('Cancelar'), role: 'cancel' }, { text: t('Guardar'), role: 'ok' }],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss<{ values: { v: string } }>();
    const v = data?.values?.v?.trim();
    return role === 'ok' && v ? v : null;
  }

  volver() {
    this.nav.navigateBack('/tabs/estudio');
  }
}

function nombreArchivo(s: string): string {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w\- ]+/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'mezcla'
  );
}
