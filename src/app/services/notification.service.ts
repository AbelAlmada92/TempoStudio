import { Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { t } from '../i18n/i18n';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  constructor(private toast: ToastController) {}

  ok(mensaje: string) {
    return this.mostrar(mensaje, 'success', 'checkmark-circle-outline');
  }

  error(mensaje: string) {
    return this.mostrar(mensaje, 'danger', 'alert-circle-outline');
  }

  info(mensaje: string) {
    return this.mostrar(mensaje, 'medium', 'information-circle-outline');
  }

  /**
   * Aviso con botón "Deshacer" (reemplaza al "¿Seguro?" en borrados que se pueden revertir).
   * Devuelve `true` si la persona tocó Deshacer antes de que se cierre.
   */
  async conDeshacer(message: string, duracionMs = 6000): Promise<boolean> {
    const aviso = await this.toast.create({
      message: t(message),
      icon: 'trash-outline',
      duration: duracionMs,
      position: 'top',
      cssClass: 'app-toast',
      buttons: [{ text: t('Deshacer'), role: 'deshacer' }],
    });
    await aviso.present();
    const { role } = await aviso.onDidDismiss();
    return role === 'deshacer';
  }

  /** Los mensajes se escriben en español y se traducen acá (los que llevan datos ya llegan traducidos). */
  private async mostrar(message: string, color: string, icon: string) {
    const aviso = await this.toast.create({
      message: t(message),
      color,
      icon,
      duration: 2800,
      position: 'top',
      cssClass: 'app-toast',
    });
    await aviso.present();
  }
}
