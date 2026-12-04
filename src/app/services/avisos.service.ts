import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { AudioContextService } from './audio/audio-context.service';

/**
 * Avisos de la práctica: sonido + vibración en primer plano, y notificación local
 * programada para cuando la app está en segundo plano (pomodoro).
 *
 * En el navegador las notificaciones usan la API Notification (piden permiso);
 * en Android usan el sistema de notificaciones nativo.
 */
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private audio = inject(AudioContextService);
  private permiso: boolean | null = null;

  /** Aviso inmediato en primer plano. */
  async sonar(veces = 2) {
    this.audio.campana(veces).catch(() => undefined);
    try {
      await Haptics.notification({ type: NotificationType.Success });
    } catch {
      /* sin vibración */
    }
  }

  /** Vibración de aviso (en el navegador no hace nada si no hay soporte). */
  async vibrar() {
    try {
      await Haptics.notification({ type: NotificationType.Warning });
    } catch {
      navigator.vibrate?.([200, 100, 200]);
    }
  }

  /** Pide permiso para notificaciones (una vez). */
  async pedirPermiso(): Promise<boolean> {
    if (this.permiso !== null) return this.permiso;
    try {
      if (!Capacitor.isNativePlatform() && !('Notification' in window)) return (this.permiso = false);
      const estado = await LocalNotifications.checkPermissions();
      const final = estado.display === 'granted' ? estado : await LocalNotifications.requestPermissions();
      this.permiso = final.display === 'granted';
    } catch {
      this.permiso = false;
    }
    return this.permiso;
  }

  /** Programa una notificación para dentro de `ms` milisegundos (reemplaza la anterior con ese id). */
  async programar(id: number, titulo: string, cuerpo: string, ms: number) {
    if (!(await this.pedirPermiso())) return;
    try {
      await this.cancelar(id);
      await LocalNotifications.schedule({
        notifications: [
          {
            id,
            title: titulo,
            body: cuerpo,
            schedule: { at: new Date(Date.now() + ms), allowWhileIdle: true },
          },
        ],
      });
    } catch (e) {
      console.warn('No se pudo programar la notificación', e);
    }
  }

  async cancelar(id: number) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id }] });
    } catch {
      /* nada que cancelar */
    }
  }
}
