import { Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { ActionSheetController, AlertController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { PerfilService } from '../../services/perfil.service';
import { ThemeService } from '../../services/theme.service';
import { NotificationService } from '../../services/notification.service';
import { FotoPerfilService, FuenteFoto } from '../../services/foto-perfil.service';
import { ModoTema, PerfilUsuario } from '../../models/perfil.model';
import { ACENTOS, ESTILOS, INSTRUMENTOS, NIVELES, nombreDe } from '../../data/catalogos';

import { IDIOMAS, Idioma, cambiarIdioma, idioma, t } from '../../i18n/i18n';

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
  private sheets = inject(ActionSheetController);
  private fotos = inject(FotoPerfilService);
  private location = inject(Location);

  subiendoFoto = false;

  readonly acentos = ACENTOS;
  readonly idiomas = IDIOMAS;
  readonly idioma = idioma;
  readonly modos: { id: ModoTema; nombre: string; icon: string }[] = [
    { id: 'sistema', nombre: 'Sistema', icon: 'phone-portrait-outline' },
    { id: 'claro', nombre: 'Claro', icon: 'sunny-outline' },
    { id: 'oscuro', nombre: 'Oscuro', icon: 'moon-outline' },
  ];

  /** Vuelve a la pestaña de la que vino; si se abrió directo, al metrónomo. */
  volver() {
    const navegoAntes = (history.state?.navigationId ?? 1) > 1;
    if (navegoAntes) this.location.back();
    else this.router.navigateByUrl('/tabs/metronomo', { replaceUrl: true });
  }

  iniciales(p: PerfilUsuario): string {
    return ((p.nombre?.[0] ?? '') + (p.apellido?.[0] ?? '')).toUpperCase() || '?';
  }

  /** Menú para sacar, elegir o quitar la foto de perfil. */
  async cambiarFoto(p: PerfilUsuario) {
    if (this.subiendoFoto) return;
    const buttons: { text: string; icon: string; role?: string; data?: string }[] = [
      { text: t('Sacar una foto'), icon: 'camera-outline', data: 'camara' },
      { text: t('Elegir de la galería'), icon: 'image-outline', data: 'galeria' },
    ];
    if (p.foto) buttons.push({ text: t('Quitar foto'), icon: 'trash-outline', role: 'destructive', data: 'quitar' });
    buttons.push({ text: t('Cancelar'), icon: 'close', role: 'cancel' });

    const sheet = await this.sheets.create({ header: t('Foto de perfil'), buttons });
    await sheet.present();
    const { data } = await sheet.onDidDismiss<string>();
    if (!data) return;

    try {
      const foto = data === 'quitar' ? null : await this.fotos.obtener(data as FuenteFoto);
      if (foto === null && data !== 'quitar') return;
      this.subiendoFoto = true;
      await this.perfiles.guardarFoto(p.uid, foto);
      this.notify.ok(foto ? '¡Foto actualizada!' : 'Foto quitada.');
    } catch (e) {
      console.error(e);
      this.notify.error('No se pudo guardar la foto. Probá de nuevo.');
    } finally {
      this.subiendoFoto = false;
    }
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

  async setIdioma(ev: CustomEvent) {
    await cambiarIdioma(ev.detail.value as Idioma);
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
      header: t('Cerrar sesión'),
      message: t('¿Querés salir de tu cuenta?'),
      buttons: [
        { text: t('Cancelar'), role: 'cancel' },
        {
          text: t('Salir'),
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
