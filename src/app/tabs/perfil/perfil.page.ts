import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { PerfilService } from '../../services/perfil.service';
import { ThemeService } from '../../services/theme.service';
import { NotificationService } from '../../services/notification.service';
import { ModoTema, PerfilUsuario } from '../../models/perfil.model';
import { ACENTOS, ESTILOS, INSTRUMENTOS, NIVELES, nombreDe } from '../../data/catalogos';

@Component({
  selector: 'app-perfil',
  templateUrl: './perfil.page.html',
  styleUrls: ['./perfil.page.scss'],
  standalone: false,
})
export class PerfilPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private alerts = inject(AlertController);
  private notify = inject(NotificationService);
  readonly perfiles = inject(PerfilService);
  readonly theme = inject(ThemeService);

  readonly acentos = ACENTOS;
  readonly modos: { id: ModoTema; nombre: string; icon: string }[] = [
    { id: 'sistema', nombre: 'Sistema', icon: 'phone-portrait-outline' },
    { id: 'claro', nombre: 'Claro', icon: 'sunny-outline' },
    { id: 'oscuro', nombre: 'Oscuro', icon: 'moon-outline' },
  ];

  iniciales(p: PerfilUsuario): string {
    return ((p.nombre?.[0] ?? '') + (p.apellido?.[0] ?? '')).toUpperCase() || '?';
  }

  instrumento(id: string) {
    return nombreDe(INSTRUMENTOS, id);
  }

  estilo(id: string) {
    return nombreDe(ESTILOS, id);
  }

  nivel(id: string) {
    return NIVELES.find(n => n.id === id)?.nombre ?? id;
  }

  setModo(ev: CustomEvent) {
    this.theme.setModo(ev.detail.value as ModoTema);
    this.sincronizarTema();
  }

  setAcento(id: string) {
    this.theme.setAcento(id);
    this.sincronizarTema();
  }

  /** Guarda las preferencias de tema en el perfil (para tenerlas en otro dispositivo). */
  private async sincronizarTema() {
    const user = this.auth.usuarioActual;
    if (!user) return;
    try {
      await this.perfiles.guardarPreferencias(user.uid, this.theme.preferencias);
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo guardar la apariencia en tu cuenta.');
    }
  }

  async cerrarSesion() {
    const alert = await this.alerts.create({
      header: 'Cerrar sesión',
      message: '¿Querés salir de tu cuenta?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Salir',
          handler: async () => {
            await this.auth.logout();
            await this.router.navigateByUrl('/login', { replaceUrl: true });
          },
        },
      ],
    });
    await alert.present();
  }
}
