import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, NavController } from '@ionic/angular';
import { catchError, firstValueFrom, filter, of, take, timeout } from 'rxjs';
import { RutinasService, minutosRutina, nuevoIdBloque } from '../../../services/rutinas.service';
import { NotificationService } from '../../../services/notification.service';
import { BloqueRutina, Rutina, TipoRutina } from '../../../models/practica.model';
import { duracionTexto } from '../../../utils/fechas';
import { diasAbreviados, diasLargos } from '../../../i18n/i18n';

import { t } from '../../../i18n/i18n';
const SUGERENCIAS: Omit<BloqueRutina, 'id'>[] = [
  { titulo: 'Calentamiento', minutos: 10, bpmObjetivo: 70 },
  { titulo: 'Técnica', minutos: 15, bpmObjetivo: 80 },
  { titulo: 'Escalas y arpegios', minutos: 10, bpmObjetivo: 90 },
  { titulo: 'Lectura', minutos: 10 },
  { titulo: 'Repertorio', minutos: 20 },
  { titulo: 'Improvisación', minutos: 15 },
  { titulo: 'Entrenamiento auditivo', minutos: 10 },
];

@Component({
  selector: 'app-rutina-editor',
  templateUrl: './rutina-editor.page.html',
  styleUrls: ['./rutina-editor.page.scss'],
  standalone: false,
})
export class RutinaEditorPage implements OnInit {
  private route = inject(ActivatedRoute);
  private nav = inject(NavController);
  private alerts = inject(AlertController);
  private notify = inject(NotificationService);
  private rutinasSrv = inject(RutinasService);

  readonly sugerencias = SUGERENCIAS;
  /** Lunes a domingo en el idioma activo. */
  get diasSemana() {
    const cortos = diasAbreviados();
    return diasLargos().map((nombre, i) => ({ i, corto: cortos[i].slice(0, 2), nombre }));
  }
  readonly diasMes = Array.from({ length: 31 }, (_, i) => i + 1);
  readonly tipos: { id: TipoRutina; nombre: string }[] = [
    { id: 'diaria', nombre: 'Diaria' },
    { id: 'semanal', nombre: 'Semanal' },
    { id: 'mensual', nombre: 'Mensual' },
  ];

  id: string | null = null;
  cargando = true;
  guardando = false;
  intento = false;
  rutina: Rutina = this.vacia();

  get total(): string {
    return duracionTexto(minutosRutina(this.rutina));
  }

  get errores() {
    return {
      nombre: !this.rutina.nombre.trim(),
      dias: this.rutina.tipo !== 'diaria' && this.rutina.dias.length === 0,
      bloques: this.rutina.bloques.length === 0 || this.rutina.bloques.some(b => !b.titulo.trim() || !(b.minutos > 0)),
    };
  }

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id && id !== 'nueva') {
      this.id = id;
      // La primera emisión puede venir vacía (caché local); esperamos hasta encontrarla o 5 s.
      const lista = await firstValueFrom(
        this.rutinasSrv.rutinas$.pipe(
          filter(rs => rs.some(r => r.id === id)),
          take(1),
          timeout(5000),
          catchError(() => of([] as Rutina[]))
        )
      );
      const encontrada = lista.find(r => r.id === id);
      if (encontrada) {
        this.rutina = structuredClone({ ...encontrada, bloques: encontrada.bloques.map(b => ({ ...b })) });
      } else {
        this.notify.error('No encontramos esa rutina.');
        this.nav.navigateBack('/tabs/practica');
      }
    }
    this.cargando = false;
  }

  setTipo(ev: CustomEvent) {
    this.rutina.tipo = ev.detail.value as TipoRutina;
    this.rutina.dias = [];
  }

  alternarDia(d: number) {
    const i = this.rutina.dias.indexOf(d);
    if (i >= 0) this.rutina.dias.splice(i, 1);
    else this.rutina.dias.push(d);
  }

  diasHabiles() {
    this.rutina.dias = [0, 1, 2, 3, 4];
  }

  agregarBloque(base?: Omit<BloqueRutina, 'id'>) {
    this.rutina.bloques.push({
      id: nuevoIdBloque(),
      titulo: base?.titulo ?? '',
      minutos: base?.minutos ?? 10,
      bpmObjetivo: base?.bpmObjetivo ?? null,
      notas: '',
    });
  }

  quitarBloque(i: number) {
    this.rutina.bloques.splice(i, 1);
  }

  mover(i: number, delta: number) {
    const j = i + delta;
    if (j < 0 || j >= this.rutina.bloques.length) return;
    const b = this.rutina.bloques;
    [b[i], b[j]] = [b[j], b[i]];
  }

  numero(v: unknown): number | null {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  async guardar() {
    this.intento = true;
    const e = this.errores;
    if (e.nombre || e.dias || e.bloques) {
      this.notify.error('Revisá los campos marcados.');
      return;
    }
    this.guardando = true;
    try {
      if (this.id) await this.rutinasSrv.actualizar(this.id, this.rutina);
      else await this.rutinasSrv.crear(this.rutina);
      this.notify.ok(this.id ? 'Rutina actualizada.' : 'Rutina creada.');
      this.nav.navigateBack('/tabs/practica');
    } catch (err) {
      console.error(err);
      this.notify.error('No se pudo guardar la rutina.');
    } finally {
      this.guardando = false;
    }
  }

  /** Borra al instante y ofrece "Deshacer" (las sesiones ya registradas se conservan igual). */
  async eliminar() {
    if (!this.id) return;
    const nombre = this.rutina.nombre;
    let deshacer: () => Promise<void>;
    try {
      deshacer = await this.rutinasSrv.eliminar(this.id);
    } catch {
      this.notify.error('No se pudo eliminar.');
      return;
    }
    this.nav.navigateBack('/tabs/practica');
    if (await this.notify.conDeshacer(t('Rutina "{nombre}" eliminada.', { nombre }))) {
      try {
        await deshacer();
        this.notify.ok('Rutina recuperada.');
      } catch {
        this.notify.error('No se pudo recuperar la rutina.');
      }
    }
  }

  private vacia(): Rutina {
    return {
      nombre: '',
      tipo: 'semanal',
      dias: [],
      activa: true,
      bloques: [],
    };
  }
}
