import { Component, computed, inject } from '@angular/core';
import { AlertController, NavController } from '@ionic/angular';
import { SesionEnCursoService } from '../../../services/sesion-en-curso.service';
import { PomodoroService, NOMBRE_FASE } from '../../../services/pomodoro.service';
import { MetronomoService } from '../../../services/audio/metronomo.service';
import { NotificationService } from '../../../services/notification.service';
import { duracionTexto, reloj } from '../../../utils/fechas';

import { vibrar } from '../../../services/haptica';

import { t } from '../../../i18n/i18n';
@Component({
  selector: 'app-sesion',
  templateUrl: './sesion.page.html',
  styleUrls: ['./sesion.page.scss'],
  standalone: false,
})
export class SesionPage {
  readonly vibrar = vibrar;
  readonly s = inject(SesionEnCursoService);
  readonly pomodoro = inject(PomodoroService);
  readonly metronomo = inject(MetronomoService);
  private alerts = inject(AlertController);
  private nav = inject(NavController);
  private notify = inject(NotificationService);

  readonly reloj = reloj;
  readonly duracion = duracionTexto;
  readonly nombreFase = NOMBRE_FASE;

  notas = '';
  configAbierta = false;
  guardando = false;

  /** Progreso del bloque actual 0..1 (para el anillo). */
  readonly progresoBloque = computed(() => {
    const b = this.s.bloqueActual();
    if (!b || !b.minutos) return 0;
    return Math.min(1, this.s.bloqueSeg() / (b.minutos * 60));
  });

  readonly enDescanso = computed(
    () => !!this.s.estado()?.usarPomodoro && this.pomodoro.esDescanso() && !this.s.corriendo()
  );

  readonly resumen = computed(() => (this.s.estado()?.terminada ? this.s.resumen() : null));

  /** Circunferencia del anillo (r = 88). */
  readonly circ = 2 * Math.PI * 88;

  async terminar() {
    const alerta = await this.alerts.create({
      header: t('Terminar sesión'),
      message: t('Llevás {tiempo} de práctica. ¿Terminar ahora?', { tiempo: duracionTexto(this.s.totalSeg() / 60) }),
      buttons: [
        { text: t('Seguir'), role: 'cancel' },
        { text: t('Terminar'), handler: () => this.s.terminar() },
      ],
    });
    await alerta.present();
  }

  async guardar() {
    this.guardando = true;
    try {
      await this.s.guardar(this.notas);
      this.notas = '';
      this.notify.ok('¡Sesión guardada! Buen trabajo.');
      this.nav.navigateBack('/tabs/practica');
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo guardar la sesión. Revisá tu conexión.');
    } finally {
      this.guardando = false;
    }
  }

  async descartar() {
    const alerta = await this.alerts.create({
      header: t('Descartar sesión'),
      message: t('No se va a registrar este tiempo de práctica.'),
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        {
          text: t('Descartar'),
          role: 'destructive',
          handler: () => {
            this.s.descartar();
            this.nav.navigateBack('/tabs/practica');
          },
        },
      ],
    });
    await alerta.present();
  }
}
