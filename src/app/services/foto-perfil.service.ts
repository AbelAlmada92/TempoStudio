import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { ModalController } from '@ionic/angular';
import { CamaraModalComponent } from '../shared/components/camara-modal/camara-modal.component';

import { t } from '../i18n/i18n';
/** Lado de la foto guardada (cuadrada). 320 px en JPEG ≈ 20–40 KB. */
const LADO = 320;
const CALIDAD = 0.82;

export type FuenteFoto = 'camara' | 'galeria';

/**
 * Obtiene una foto de perfil (cámara o galería), la recorta cuadrada y la achica.
 *
 * Se guarda como data URL dentro del documento users/{uid} (Firestore admite hasta 1 MB
 * por documento), así no hace falta Firebase Storage, que hoy exige el plan Blaze.
 */
@Injectable({ providedIn: 'root' })
export class FotoPerfilService {
  private modals = inject(ModalController);

  async obtener(fuente: FuenteFoto): Promise<string | null> {
    const original = Capacitor.isNativePlatform()
      ? await this.desdeNativo(fuente)
      : fuente === 'camara'
        ? await this.desdeCamaraWeb()
        : await this.desdeArchivo();
    return original ? recortarCuadrada(original) : null;
  }

  private async desdeNativo(fuente: FuenteFoto): Promise<string | null> {
    try {
      const foto = await Camera.getPhoto({
        source: fuente === 'camara' ? CameraSource.Camera : CameraSource.Photos,
        resultType: CameraResultType.DataUrl,
        quality: 85,
        width: 800,
        allowEditing: true,
        correctOrientation: true,
        promptLabelHeader: t('Foto de perfil'),
      });
      return foto.dataUrl ?? null;
    } catch (e) {
      // El usuario canceló.
      if (String(e).toLowerCase().includes('cancel')) return null;
      throw e;
    }
  }

  /** En el navegador: vista previa de la cámara con getUserMedia (si no hay, elegir archivo). */
  private async desdeCamaraWeb(): Promise<string | null> {
    if (!navigator.mediaDevices?.getUserMedia) return this.desdeArchivo(true);
    const modal = await this.modals.create({ component: CamaraModalComponent, cssClass: 'camera-modal' });
    await modal.present();
    const { data } = await modal.onWillDismiss<string | null>();
    if (data === 'archivo') return this.desdeArchivo(true);
    return data ?? null;
  }

  private desdeArchivo(capturar = false): Promise<string | null> {
    return new Promise(resolve => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (capturar) input.setAttribute('capture', 'user');
      input.onchange = () => {
        const archivo = input.files?.[0];
        if (!archivo) return resolve(null);
        const lector = new FileReader();
        lector.onload = () => resolve(lector.result as string);
        lector.onerror = () => resolve(null);
        lector.readAsDataURL(archivo);
      };
      // Si se cierra el selector sin elegir, los navegadores modernos emiten "cancel".
      input.addEventListener('cancel', () => resolve(null));
      input.click();
    });
  }
}

/** Recorta al centro en un cuadrado de `lado` px y lo devuelve como JPEG. */
export function recortarCuadrada(dataUrl: string, lado = LADO): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const min = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - min) / 2;
      const sy = (img.naturalHeight - min) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = lado;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, min, min, 0, 0, lado, lado);
      resolve(canvas.toDataURL('image/jpeg', CALIDAD));
    };
    img.onerror = () => reject(new Error('No se pudo leer la imagen'));
    img.src = dataUrl;
  });
}
