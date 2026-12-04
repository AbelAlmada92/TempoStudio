/// <reference lib="webworker" />

/**
 * Cambio de tono en segundo plano: el vocoder de fase es pesado (unos segundos por minuto
 * de audio) y en el hilo principal trababa la pantalla.
 *
 * Entrada: `{ canales: Float32Array[], semitonos: number }` (transferidos).
 * Salida: mensajes `{ tipo: 'progreso', valor }` y al final `{ tipo: 'listo', canales }`.
 */
import { cambiarTono } from './dsp';

addEventListener('message', async ({ data }: MessageEvent<{ canales: Float32Array[]; semitonos: number }>) => {
  try {
    const { canales, semitonos } = data;
    const salida: Float32Array[] = [];
    let ultimo = -1;
    for (let c = 0; c < canales.length; c++) {
      const res = await cambiarTono(canales[c], semitonos, f => {
        const valor = (c + f) / canales.length;
        // Limita los mensajes a ~1 por punto porcentual.
        if (valor - ultimo >= 0.01 || valor === 1) {
          ultimo = valor;
          postMessage({ tipo: 'progreso', valor });
        }
      });
      salida.push(res);
    }
    postMessage({ tipo: 'listo', canales: salida }, salida.map(x => x.buffer));
  } catch (e) {
    postMessage({ tipo: 'error', mensaje: String(e) });
  }
});
