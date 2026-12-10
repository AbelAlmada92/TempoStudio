/**
 * Procesamiento de audio "offline" para el estudio:
 * - cambio de tono sin cambiar la duración (vocoder de fase + remuestreo),
 * - picos para dibujar la forma de onda,
 * - codificación WAV y MP3.
 */

// ---------------------------------------------------------------------------
// FFT (radix-2, in-place) — suficiente para ventanas de 2048 muestras.
// ---------------------------------------------------------------------------

class Fft {
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly rev: Uint32Array;

  constructor(readonly n: number) {
    this.cos = new Float32Array(n / 2);
    this.sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / n);
      this.sin[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    const bits = Math.log2(n);
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
  }

  /** Transformada in-place. `inversa` no normaliza (dividir por n después). */
  transformar(re: Float32Array, im: Float32Array, inversa = false) {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const j = this.rev[i];
      if (j > i) {
        let t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    const signo = inversa ? -1 : 1;
    for (let tam = 2; tam <= n; tam <<= 1) {
      const mitad = tam >> 1;
      const paso = n / tam;
      for (let i = 0; i < n; i += tam) {
        for (let j = 0, k = 0; j < mitad; j++, k += paso) {
          const wr = this.cos[k];
          const wi = signo * this.sin[k];
          const a = i + j;
          const b = a + mitad;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Cambio de tono
// ---------------------------------------------------------------------------

const N = 2048;
const HOP = N / 4;

/**
 * Cambia el tono `semitonos` sin cambiar la duración.
 * 1) Estira el tiempo por `p = 2^(semitonos/12)` con un vocoder de fase (mantiene el tono).
 * 2) Lo vuelve a la duración original leyendo a velocidad `p`, lo que multiplica el tono por `p`.
 *
 * Es asincrónico y cede el hilo cada tanto para no congelar la pantalla.
 */
export async function cambiarTono(
  entrada: Float32Array,
  semitonos: number,
  progreso?: (p: number) => void
): Promise<Float32Array> {
  if (!semitonos) return entrada.slice();
  const p = Math.pow(2, semitonos / 12);
  const estirada = await estirarTiempo(entrada, p, f => progreso?.(f * 0.95));
  const salida = remuestrear(estirada, p, entrada.length);
  progreso?.(1);
  return salida;
}

async function estirarTiempo(x: Float32Array, factor: number, progreso?: (p: number) => void): Promise<Float32Array> {
  const ha = HOP;
  const hs = Math.max(1, Math.round(HOP * factor));
  const fft = new Fft(N);
  const ventana = new Float32Array(N);
  for (let i = 0; i < N; i++) ventana[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);

  const tramas = Math.max(1, Math.ceil((x.length + N) / ha));
  const largoSalida = tramas * hs + N;
  const y = new Float32Array(largoSalida);
  const norma = new Float32Array(largoSalida);

  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const faseAnterior = new Float32Array(N / 2 + 1);
  const faseSintesis = new Float32Array(N / 2 + 1);
  const omega = new Float32Array(N / 2 + 1);
  for (let k = 0; k <= N / 2; k++) omega[k] = (2 * Math.PI * k * ha) / N;

  for (let t = 0; t < tramas; t++) {
    const inicio = t * ha - N; // arrancamos antes del inicio para no perder el ataque
    for (let i = 0; i < N; i++) {
      const idx = inicio + i;
      re[i] = idx >= 0 && idx < x.length ? x[idx] * ventana[i] : 0;
      im[i] = 0;
    }
    fft.transformar(re, im);

    for (let k = 0; k <= N / 2; k++) {
      const mag = Math.hypot(re[k], im[k]);
      const fase = Math.atan2(im[k], re[k]);
      let delta = fase - faseAnterior[k] - omega[k];
      delta -= 2 * Math.PI * Math.round(delta / (2 * Math.PI));
      faseAnterior[k] = fase;
      faseSintesis[k] = t === 0 ? fase : faseSintesis[k] + ((omega[k] + delta) * hs) / ha;
      re[k] = mag * Math.cos(faseSintesis[k]);
      im[k] = mag * Math.sin(faseSintesis[k]);
      // Simetría conjugada para que la salida sea real.
      if (k > 0 && k < N / 2) {
        re[N - k] = re[k];
        im[N - k] = -im[k];
      }
    }
    fft.transformar(re, im, true);

    const off = t * hs;
    for (let i = 0; i < N; i++) {
      const w = ventana[i];
      y[off + i] += (re[i] / N) * w;
      norma[off + i] += w * w;
    }

    if (t % 150 === 0) {
      progreso?.(t / tramas);
      await new Promise(r => setTimeout(r));
    }
  }

  // Normalización por el solapamiento de ventanas; descartamos el relleno inicial.
  const desfase = Math.round((N * hs) / ha);
  const largoUtil = Math.round(x.length * factor);
  const out = new Float32Array(largoUtil);
  for (let i = 0; i < largoUtil; i++) {
    const j = i + desfase;
    if (j < largoSalida) out[i] = norma[j] > 1e-3 ? y[j] / norma[j] : 0;
  }
  return out;
}

/** Lee `x` a velocidad `velocidad` (interpolación lineal) y devuelve `largo` muestras. */
function remuestrear(x: Float32Array, velocidad: number, largo: number): Float32Array {
  const out = new Float32Array(largo);
  for (let i = 0; i < largo; i++) {
    const pos = i * velocidad;
    const j = Math.floor(pos);
    if (j + 1 >= x.length) break;
    const f = pos - j;
    out[i] = x[j] * (1 - f) + x[j + 1] * f;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Forma de onda
// ---------------------------------------------------------------------------

/** `cantidad` picos normalizados (0..1) para dibujar la onda. */
export function calcularPicos(x: Float32Array, cantidad = 400): number[] {
  const bloque = Math.max(1, Math.floor(x.length / cantidad));
  const picos: number[] = [];
  let max = 0;
  for (let i = 0; i < cantidad; i++) {
    let p = 0;
    const fin = Math.min(x.length, (i + 1) * bloque);
    for (let j = i * bloque; j < fin; j++) {
      const v = Math.abs(x[j]);
      if (v > p) p = v;
    }
    picos.push(p);
    if (p > max) max = p;
  }
  return picos.map(p => Math.round((max ? p / max : 0) * 100) / 100);
}

// ---------------------------------------------------------------------------
// Codificación
// ---------------------------------------------------------------------------

/** WAV PCM 16 bits. `canales` = una Float32Array por canal (mismo largo). */
export function codificarWav(canales: Float32Array[], sampleRate: number): Blob {
  const nc = canales.length;
  const largo = canales[0]?.length ?? 0;
  const bytesDatos = largo * nc * 2;
  const buf = new ArrayBuffer(44 + bytesDatos);
  const v = new DataView(buf);
  const texto = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  texto(0, 'RIFF');
  v.setUint32(4, 36 + bytesDatos, true);
  texto(8, 'WAVE');
  texto(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, nc, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * nc * 2, true);
  v.setUint16(32, nc * 2, true);
  v.setUint16(34, 16, true);
  texto(36, 'data');
  v.setUint32(40, bytesDatos, true);
  let o = 44;
  for (let i = 0; i < largo; i++) {
    for (let c = 0; c < nc; c++) {
      const s = Math.max(-1, Math.min(1, canales[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** MP3 (192 kbps) con lamejs; se carga recién cuando hace falta. */
export async function codificarMp3(
  canales: Float32Array[],
  sampleRate: number,
  progreso?: (p: number) => void
): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  // MP3 admite 32/44.1/48 kHz; los navegadores suelen trabajar a 44.1 o 48 kHz.
  const enc = new Mp3Encoder(canales.length, sampleRate, 192);
  const aInt16 = (x: Float32Array) => {
    const out = new Int16Array(x.length);
    for (let i = 0; i < x.length; i++) {
      const s = Math.max(-1, Math.min(1, x[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  };
  const izq = aInt16(canales[0]);
  const der = canales[1] ? aInt16(canales[1]) : undefined;
  const partes: Uint8Array[] = [];
  const bloque = 1152 * 20;
  for (let i = 0; i < izq.length; i += bloque) {
    const mp3 = enc.encodeBuffer(izq.subarray(i, i + bloque), der?.subarray(i, i + bloque));
    if (mp3.length) partes.push(new Uint8Array(mp3));
    if ((i / bloque) % 20 === 0) {
      progreso?.(i / izq.length);
      await new Promise(r => setTimeout(r));
    }
  }
  const fin = enc.flush();
  if (fin.length) partes.push(new Uint8Array(fin));
  progreso?.(1);
  return new Blob(partes as BlobPart[], { type: 'audio/mpeg' });
}

// ---------------------------------------------------------------------------
// Calibración de latencia
// ---------------------------------------------------------------------------

/**
 * Para cada clic busca, en los 400 ms siguientes, el primer momento en que la señal supera
 * con claridad el ruido de fondo. Usa la mediana para descartar golpes o ruidos sueltos.
 */
export function medirRetardo(trozos: { t: number; d: Float32Array }[], tiempos: number[], sr: number): number | null {
  if (!trozos.length) return null;
  const total = trozos.reduce((n, c) => n + c.d.length, 0);
  const x = new Float32Array(total);
  let o = 0;
  for (const c of trozos) {
    x.set(c.d, o);
    o += c.d.length;
  }
  const inicio = trozos[0].t;

  const retardos: number[] = [];
  for (const tc of tiempos) {
    const i0 = Math.round((tc - inicio) * sr);
    const ruidoDesde = Math.max(0, i0 - Math.round(0.1 * sr));
    if (i0 <= ruidoDesde || i0 >= x.length) continue;
    const ruido = rmsDe(x.subarray(ruidoDesde, i0));
    const fin = Math.min(x.length, i0 + Math.round(0.4 * sr));
    let pico = 0;
    for (let i = i0; i < fin; i++) pico = Math.max(pico, Math.abs(x[i]));
    if (pico < 0.01 || pico < ruido * 6) continue; // no se escuchó el clic
    const umbral = ruido + (pico - ruido) * 0.3;
    for (let i = i0; i < fin; i++) {
      if (Math.abs(x[i]) >= umbral) {
        retardos.push((i - i0) / sr);
        break;
      }
    }
  }
  if (retardos.length < Math.ceil(tiempos.length / 2)) return null;
  retardos.sort((a, b) => a - b);
  const mediana = retardos[Math.floor(retardos.length / 2)];
  // Si los clics llegaron con tiempos muy distintos, la medida no es confiable.
  const cercanos = retardos.filter(r => Math.abs(r - mediana) < 0.015).length;
  if (cercanos < Math.ceil(retardos.length * 0.6)) return null;
  return Math.round(mediana * 1000);
}

function rmsDe(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length));
}
