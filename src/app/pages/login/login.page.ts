import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { AuthService, firebaseConfigurado, mensajeErrorAuth } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';

import { t } from '../../i18n/i18n';
@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  standalone: false,
})
export class LoginPage {
  /** Barras del ecualizador decorativo. */
  readonly barras = Array.from({ length: 16 });
  private auth = inject(AuthService);
  private router = inject(Router);
  private notify = inject(NotificationService);
  private alerts = inject(AlertController);

  readonly configurado = firebaseConfigurado();
  email = '';
  password = '';
  cargando = false;

  async ingresar() {
    if (this.cargando) return;
    if (!this.email.trim() || !this.password) {
      this.notify.error('Completá email y contraseña.');
      return;
    }
    this.cargando = true;
    try {
      await this.auth.login(this.email, this.password);
      await this.router.navigateByUrl('/tabs', { replaceUrl: true });
    } catch (e) {
      console.error(e);
      this.notify.error(mensajeErrorAuth(e));
    } finally {
      this.cargando = false;
    }
  }

  async olvideMiClave() {
    const alert = await this.alerts.create({
      header: t('Recuperar contraseña'),
      message: t('Te enviamos un email para crear una nueva.'),
      inputs: [{ name: 'email', type: 'email', placeholder: t('tu@email.com'), value: this.email }],
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        {
          text: t('Enviar'),
          handler: async ({ email }) => {
            if (!email?.trim()) return false;
            try {
              await this.auth.recuperarPassword(email);
              this.notify.ok('Listo. Revisá tu bandeja de entrada.');
            } catch (e) {
              this.notify.error(mensajeErrorAuth(e));
            }
            return true;
          },
        },
      ],
    });
    await alert.present();
  }
}
