import { Injectable, inject } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { FasePomodoro } from '../models/practica.model';
import { NOMBRE_FASE, PomodoroService } from './pomodoro.service';
import { SesionEnCursoService } from './sesion-en-curso.service';

/** Máximo que insiste la alarma si nadie la confirma. */
const INSISTIR_MAX_MS = 60_000;
const PAUSA_ENTRE_ALARMAS_MS = 2500;

/**
 * Aviso visible del pomodoro: cuando termina una fase muestra un cartel con lo que sigue
 * y (si está configurado) repite la alarma hasta que se confirme.
 * Se instancia desde TabsPage, así funciona en cualquier pestaña.
 */
@Injectable({ providedIn: 'root' })
export class PomodoroAlarmaService {
  private pomodoro = inject(PomodoroService);
  private sesion = inject(SesionEnCursoService);
  private alerts = inject(AlertController);
  private toasts = inject(ToastController);

  private alerta?: HTMLIonAlertElement;
  private repetir?: ReturnType<typeof setTimeout>;
  private iniciado = false;

  iniciar() {
    if (this.iniciado) return;
    this.iniciado = true;
    this.pomodoro.alarma.subscribe(a => this.mostrar(a.termino, a.siguiente, a.autoIniciada));
    this.pomodoro.previo.subscribe(f => this.avisoPrevio(f));
  }

  private async mostrar(termino: FasePomodoro, siguiente: FasePomodoro, autoIniciada: boolean) {
    await this.cerrar();
    const c = this.pomodoro.config();
    const finPractica = termino === 'trabajo';
    const minDescanso = siguiente === 'largo' ? c.descansoLargo : c.descansoCorto;
    const n = this.pomodoro.completados();

    const header = finPractica ? '⏰ ¡Terminó el pomodoro!' : '🎵 ¡Se terminó el descanso!';
    const message = finPractica
      ? `Llevás ${n} ${n === 1 ? 'pomodoro' : 'pomodoros'}. ` +
        (autoIniciada
          ? `Ya empezó tu ${NOMBRE_FASE[siguiente].toLowerCase()} de ${minDescanso} min: estirá y descansá el oído.`
          : `Te toca un ${NOMBRE_FASE[siguiente].toLowerCase()} de ${minDescanso} min.`)
      : `Hora de volver a practicar: ${c.trabajo} min de concentración.`;

    const buttons = finPractica
      ? [
          { text: 'Seguir practicando', role: 'seguir', handler: () => this.sesion.reanudar() },
          autoIniciada
            ? { text: 'Entendido', role: 'cancel' }
            : { text: 'Empezar descanso', role: 'descanso', handler: () => this.pomodoro.iniciar() },
        ]
      : [
          { text: 'Más tarde', role: 'cancel' },
          { text: 'Volver a practicar', role: 'practicar', handler: () => this.sesion.reanudar() },
        ];

    this.alerta = await this.alerts.create({
      header,
      message,
      cssClass: 'pomo-alert',
      backdropDismiss: true,
      buttons,
    });
    this.alerta.onDidDismiss().then(() => this.pararRepetir());
    await this.alerta.present();

    // La primera alarma ya sonó desde el PomodoroService; si hay que insistir, repetimos después.
    if (c.insistir && c.alarma !== 'ninguno') {
      const desde = Date.now();
      this.repetir = setTimeout(() => this.insistir(finPractica, desde), 4000 + PAUSA_ENTRE_ALARMAS_MS);
    }
  }

  /** Repite la alarma mientras el cartel siga abierto (hasta 1 minuto). */
  private async insistir(final: boolean, desde: number) {
    if (!this.alerta || Date.now() - desde > INSISTIR_MAX_MS) return;
    const dur = await this.pomodoro.sonarAlarma(final).catch(() => 2);
    this.repetir = setTimeout(() => {
      this.insistir(final, desde);
    }, dur * 1000 + PAUSA_ENTRE_ALARMAS_MS);
  }

  private async avisoPrevio(fase: FasePomodoro) {
    const t = await this.toasts.create({
      message: fase === 'trabajo' ? 'Queda 1 minuto de práctica' : 'Queda 1 minuto de descanso',
      duration: 2500,
      position: 'top',
      icon: 'time-outline',
    });
    await t.present();
  }

  private pararRepetir() {
    clearTimeout(this.repetir);
    this.alerta = undefined;
  }

  private async cerrar() {
    this.pararRepetir();
    await this.alerts.getTop().then(a => (a?.classList.contains('pomo-alert') ? a.dismiss() : undefined));
  }
}
