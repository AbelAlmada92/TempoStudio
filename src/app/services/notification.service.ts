import { Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular';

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

  private async mostrar(message: string, color: string, icon: string) {
    const t = await this.toast.create({
      message,
      color,
      icon,
      duration: 2800,
      position: 'top',
      cssClass: 'app-toast',
    });
    await t.present();
  }
}
