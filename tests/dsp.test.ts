import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularPicos, cambiarTono, codificarWav, medirRetardo } from '../src/app/services/estudio/dsp';

const SR = 44100;

function seno(hz: number, seg: number, amp = 0.5): Float32Array {
  const x = new Float32Array(Math.round(SR * seg));
  for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * hz * i) / SR);
  return x;
}

/**
 * Frecuencia por autocorrelación en una ventana del medio. Con un seno, 2 o 3 períodos
 * correlacionan casi igual que 1: tomamos el primer retardo que llega al 90 % del máximo.
 */
function frecuencia(x: Float32Array): number {
  const ini = Math.floor(x.length / 2) - 4096;
  const desde = Math.floor(SR / 1000);
  const hasta = Math.floor(SR / 50);
  const corr: number[] = [];
  for (let lag = desde; lag < hasta; lag++) {
    let s = 0;
    for (let i = 0; i < 4096; i++) s += x[ini + i] * x[ini + i + lag];
    corr.push(s);
  }
  const max = Math.max(...corr);
  // Primer pico local que supera el 90 % del máximo.
  for (let k = 1; k < corr.length - 1; k++) {
    if (corr[k] >= 0.9 * max && corr[k] >= corr[k - 1] && corr[k] >= corr[k + 1]) return SR / (desde + k);
  }
  return SR / (desde + corr.indexOf(max));
}

test('codificarWav arma un WAV PCM de 16 bits válido', async () => {
  const izq = new Float32Array([0, 1, -1, 2]); // 2 se recorta a 1
  const der = new Float32Array([0, 0.5, -0.5, 0]);
  const blob = codificarWav([izq, der], SR);
  const v = new DataView(await blob.arrayBuffer());
  const texto = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map(i => v.getUint8(o + i)));
  assert.equal(texto(0), 'RIFF');
  assert.equal(texto(8), 'WAVE');
  assert.equal(v.getUint16(22, true), 2, 'canales');
  assert.equal(v.getUint32(24, true), SR, 'frecuencia de muestreo');
  assert.equal(v.getUint16(34, true), 16, 'bits');
  assert.equal(v.getUint32(40, true), 4 * 2 * 2, 'bytes de datos');
  assert.equal(blob.size, 44 + 16);
  // La muestra fuera de rango no da la vuelta (sería un "click" horrible).
  assert.ok(v.getInt16(44 + 3 * 4, true) > 32000);
});

test('calcularPicos devuelve la cantidad pedida entre 0 y 1', () => {
  const p = calcularPicos(seno(220, 1), 100);
  assert.equal(p.length, 100);
  assert.ok(p.every(v => v >= 0 && v <= 1));
  assert.ok(Math.max(...p) > 0.3);
});

test('cambiarTono −12 baja una octava sin cambiar la duración', async () => {
  const x = seno(220, 1.5);
  const y = await cambiarTono(x, -12);
  assert.equal(y.length, x.length);
  const hz = frecuencia(y);
  assert.ok(Math.abs(hz - 110) < 3, `esperaba ~110 Hz y dio ${hz.toFixed(1)}`);
});

test('cambiarTono +7 sube una quinta', async () => {
  const y = await cambiarTono(seno(220, 1.5), 7);
  const hz = frecuencia(y);
  assert.ok(Math.abs(hz - 329.6) < 8, `esperaba ~330 Hz y dio ${hz.toFixed(1)}`);
});

test('cambiarTono 0 devuelve una copia igual', async () => {
  const x = seno(220, 0.2);
  const y = await cambiarTono(x, 0);
  assert.notEqual(y, x);
  assert.deepEqual(y, x);
});

// ---------- Calibración de latencia ----------

function grabacionSimulada(retardoSeg: number, tiempos: number[], ruido = 0.003, sinClics = false) {
  let semilla = 1;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const x = new Float32Array(SR * 5);
  for (let i = 0; i < x.length; i++) x[i] = azar() * ruido;
  if (!sinClics) {
    for (const t of tiempos) {
      const i0 = Math.round((t + retardoSeg) * SR);
      for (let k = 0; k < 600; k++) x[i0 + k] += 0.4 * Math.exp(-k / 150) * (k % 20 < 10 ? 1 : -1);
    }
  }
  // Como llega del AudioWorklet: trozos de 4096 muestras con su hora.
  const trozos = [];
  for (let i = 0; i < x.length; i += 4096) trozos.push({ t: i / SR, d: x.subarray(i, i + 4096) });
  return trozos;
}

const TIEMPOS = Array.from({ length: 8 }, (_, k) => 0.5 + k * 0.5);

test('medirRetardo encuentra la latencia de ida y vuelta', () => {
  const ms = medirRetardo(grabacionSimulada(0.063, TIEMPOS), TIEMPOS, SR);
  assert.ok(ms != null && Math.abs(ms - 63) <= 2, `esperaba ~63 ms y dio ${ms}`);
});

test('medirRetardo devuelve null si el micrófono no escuchó los clics', () => {
  assert.equal(medirRetardo(grabacionSimulada(0.063, TIEMPOS, 0.003, true), TIEMPOS, SR), null);
});

test('medirRetardo sin grabación devuelve null', () => {
  assert.equal(medirRetardo([], TIEMPOS, SR), null);
});
