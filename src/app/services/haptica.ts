import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

/**
 * Vibración corta al tocar controles principales (play, grabar, tap tempo).
 * Solo en el celular: en la compu no hace nada.
 */
export function vibrar(fuerte = false) {
  if (!Capacitor.isNativePlatform()) return;
  Haptics.impact({ style: fuerte ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => undefined);
}
