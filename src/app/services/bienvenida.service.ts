import { Injectable, inject, signal } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { PerfilService } from './perfil.service';

import { t } from '../i18n/i18n';
const CLAVE_SALUDADO = 'ts-saludado';
const CLAVE_NUEVO = 'ts-bienvenida-nuevo';

const FRASES = [
  'Unos minutos todos los días valen más que una maratón el domingo.',
  'Practicá lento: la velocidad llega sola.',
  'Grabarte es el mejor profesor que vas a tener.',
  'Calentá antes de exigirte: tus manos te lo van a agradecer.',
  'Hoy es un buen día para subir 5 BPM.',
  'Escuchá mucho, tocá con intención.',
];

/**
 * Mensaje de bienvenida al entrar a la app:
 * - Usuario recién registrado (terminó el onboarding): cartel con un recorrido por la app.
 * - Cada vez que se abre la app con la cuenta: saludo corto con una frase de práctica.
 */
@Injectable({ providedIn: 'root' })
export class BienvenidaService {
  private toasts = inject(ToastController);
  private perfiles = inject(PerfilService);

  /** true = mostrar el recorrido de bienvenida (lo dibuja TabsPage). */
  readonly recorrido = signal(false);

  /** Lo llama el onboarding al terminar el perfil. */
  marcarUsuarioNuevo() {
    this.set(CLAVE_NUEVO, '1');
  }

  /** Lo llama el logout para que el próximo ingreso vuelva a saludar. */
  reiniciar() {
    try {
      sessionStorage.removeItem(CLAVE_SALUDADO);
    } catch {
      /* ignorar */
    }
  }

  async alEntrar() {
    if (this.get(CLAVE_NUEVO)) {
      try {
        localStorage.removeItem(CLAVE_NUEVO);
      } catch {
        /* ignorar */
      }
      this.marcarSaludado();
      this.recorrido.set(true);
      return;
    }
    if (this.yaSaludado()) return;
    this.marcarSaludado();

    const nombre = this.perfiles.perfil?.nombre?.trim();
    const frase = FRASES[Math.floor(Math.random() * FRASES.length)];
    const toast = await this.toasts.create({
      header: nombre ? t('{saludo}, {nombre}!', { saludo: saludo(), nombre }) : t('{saludo}!', { saludo: saludo() }),
      message: t(frase),
      duration: 4500,
      position: 'top',
      cssClass: 'welcome-toast',
      buttons: [{ icon: 'close', role: 'cancel', side: 'end' }],
    });
    await toast.present();
  }

  private yaSaludado(): boolean {
    try {
      return sessionStorage.getItem(CLAVE_SALUDADO) === '1';
    } catch {
      return false;
    }
  }

  private marcarSaludado() {
    try {
      sessionStorage.setItem(CLAVE_SALUDADO, '1');
    } catch {
      /* ignorar */
    }
  }

  private get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  }

  private set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignorar */
    }
  }
}

function saludo(): string {
  const h = new Date().getHours();
  if (h < 6) return t('¡Hola, ave nocturna');
  if (h < 13) return t('¡Buen día');
  if (h < 20) return t('¡Buenas tardes');
  return t('¡Buenas noches');
}
