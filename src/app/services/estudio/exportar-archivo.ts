import { Capacitor } from '@capacitor/core';

export type ResultadoExportar = 'descargado' | 'compartido' | 'cancelado';

/** Trozos de 3 MB (múltiplo de 3 para que el base64 de cada uno se pueda concatenar). */
const TROZO = 3 * 1024 * 1024;

/**
 * Entrega un archivo generado por la app (la mezcla del estudio).
 * - Navegador: descarga directa.
 * - Android/iOS: el WebView ignora las descargas con `<a download>`, así que se escribe en
 *   la caché de la app (Filesystem) y se abre el menú de compartir del sistema (Share):
 *   desde ahí se puede mandar por WhatsApp, guardar en Drive o en "Archivos".
 */
export async function exportarArchivo(blob: Blob, nombre: string, titulo: string): Promise<ResultadoExportar> {
  if (!Capacitor.isNativePlatform()) {
    descargar(blob, nombre);
    return 'descargado';
  }

  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');

  const path = `exportados/${nombre}`;
  // Se escribe por partes para no armar en memoria un base64 gigante (un WAV largo pesa ~100 MB).
  for (let i = 0; i < Math.max(1, blob.size); i += TROZO) {
    const data = await aBase64(blob.slice(i, i + TROZO));
    if (i === 0) await Filesystem.writeFile({ path, data, directory: Directory.Cache, recursive: true });
    else await Filesystem.appendFile({ path, data, directory: Directory.Cache });
  }
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });

  try {
    await Share.share({ title: titulo, dialogTitle: titulo, files: [uri] });
    return 'compartido';
  } catch (e) {
    // Cerrar el menú sin elegir nada no es un error.
    if (/cancel/i.test(String((e as Error)?.message ?? e))) return 'cancelado';
    throw e;
  }
}

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function aBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
