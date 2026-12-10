import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { ProyectosEstudioService } from '../../services/estudio/proyectos-estudio.service';
import { NotificationService } from '../../services/notification.service';
import { ProyectoEstudio } from '../../models/estudio.model';
import { tamanoTexto } from '../../services/biblioteca/archivos-locales.service';

import { t } from '../../i18n/i18n';
/** Lista de proyectos del estudio de grabación. */
@Component({
  selector: 'app-estudio',
  templateUrl: './estudio.page.html',
  styleUrls: ['./estudio.page.scss'],
  standalone: false,
})
export class EstudioPage {
  readonly proyectos = inject(ProyectosEstudioService);
  private router = inject(Router);
  private alerts = inject(AlertController);
  private notify = inject(NotificationService);

  readonly tamano = tamanoTexto;

  constructor() {
    this.refrescar();
  }

  /** Al volver de un proyecto, refresca la lista (fecha de edición, cantidad de pistas) y el espacio usado. */
  ionViewWillEnter() {
    this.refrescar();
  }

  private async refrescar() {
    await this.proyectos.cargar();
    try {
      await this.proyectos.revisarAlmacenamiento();
    } catch (e) {
      console.warn('No se pudo medir el almacenamiento', e);
    }
  }

  abrir(p: ProyectoEstudio) {
    this.router.navigate(['/tabs/estudio/proyecto', p.id]);
  }

  async nuevo() {
    const n = (this.proyectos.proyectos()?.length ?? 0) + 1;
    const alerta = await this.alerts.create({
      header: t('Nuevo proyecto'),
      message: t('Después podés cambiar el tempo y el compás.'),
      inputs: [
        { name: 'nombre', placeholder: t('Nombre'), value: `Proyecto ${n}`, attributes: { maxlength: 60 } },
        { name: 'bpm', type: 'number', placeholder: t('Tempo (BPM)'), value: 90, min: 30, max: 300 },
      ],
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        {
          text: t('Crear'),
          handler: async (v: { nombre: string; bpm: string }) => {
            const bpm = Math.min(300, Math.max(30, Math.round(Number(v.bpm) || 90)));
            try {
              const p = await this.proyectos.crear(v.nombre, bpm);
              this.abrir(p);
            } catch (e) {
              console.error(e);
              this.notify.error('No se pudo crear el proyecto en este dispositivo.');
            }
          },
        },
      ],
    });
    await alerta.present();
  }

  async eliminar(p: ProyectoEstudio, ev: Event) {
    ev.stopPropagation();
    const a = await this.alerts.create({
      header: t('Eliminar proyecto'),
      message: t('¿Eliminar "{nombre}" y sus {n} grabaciones? No se puede deshacer.', { nombre: p.nombre, n: p.pistas.length }),
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        { text: t('Eliminar'), role: 'confirm', cssClass: 'alert-danger' },
      ],
    });
    await a.present();
    const { role } = await a.onDidDismiss();
    if (role !== 'confirm') return;
    await this.proyectos.eliminar(p);
    this.notify.ok('Proyecto eliminado.');
    this.proyectos.revisarAlmacenamiento().catch(() => undefined);
  }
}
