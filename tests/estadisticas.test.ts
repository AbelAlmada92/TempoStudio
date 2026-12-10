import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evolucionTempo,
  minutosPorActividad,
  minutosPorDia,
  racha,
  resumir,
  variacion,
} from '../src/app/services/estadisticas';
import { Sesion } from '../src/app/models/practica.model';
import { claveDia, sumarDias } from '../src/app/utils/fechas';

function sesion(dia: Date, minutos: number, extra: Partial<Sesion> = {}): Sesion {
  const inicio = new Date(dia);
  inicio.setHours(18, 0, 0, 0);
  return {
    inicio: inicio.getTime(),
    fin: inicio.getTime() + minutos * 60_000,
    dia: claveDia(inicio),
    segundos: minutos * 60,
    rutinaId: null,
    rutinaNombre: 'Escalas',
    bloques: [],
    pomodoros: 0,
    notas: '',
    ...extra,
  };
}

const HOY = new Date(2026, 5, 15, 12, 0, 0);

test('resumir suma minutos, sesiones, pomodoros y días distintos', () => {
  const r = resumir([
    sesion(HOY, 30, { pomodoros: 1 }),
    sesion(HOY, 15),
    sesion(sumarDias(HOY, -1), 45, { pomodoros: 2 }),
  ]);
  assert.equal(r.minutos, 90);
  assert.equal(r.sesiones, 3);
  assert.equal(r.promedioMin, 30);
  assert.equal(r.pomodoros, 3);
  assert.equal(r.diasPracticados, 2);
});

test('resumir sin sesiones no divide por cero', () => {
  assert.equal(resumir([]).promedioMin, 0);
});

test('racha: si hoy no practicaste, sigue viva la de ayer', () => {
  const dias = [-1, -2, -3].map(d => sesion(sumarDias(HOY, d), 20));
  assert.deepEqual(racha(minutosPorDia(dias), HOY), { actual: 3, mejor: 3 });
});

test('racha: un día salteado corta la actual pero recuerda la mejor', () => {
  const dias = [0, -2, -3, -4, -5].map(d => sesion(sumarDias(HOY, d), 20));
  assert.deepEqual(racha(minutosPorDia(dias), HOY), { actual: 1, mejor: 4 });
});

test('racha: menos de 1 minuto no cuenta como día practicado', () => {
  const dias = [sesion(HOY, 0.5), sesion(sumarDias(HOY, -1), 10)];
  assert.equal(racha(minutosPorDia(dias), HOY).actual, 1);
});

test('minutosPorActividad agrupa lo que sobra en "Otras"', () => {
  const ses = ['A', 'B', 'C', 'D'].map((n, i) => sesion(HOY, 40 - i * 10, { rutinaNombre: n }));
  const r = minutosPorActividad(ses, 3);
  assert.deepEqual(
    r.map(x => [x.nombre, x.minutos]),
    [
      ['A', 40],
      ['B', 30],
      ['Otras', 30],
    ]
  );
});

test('evolucionTempo solo muestra bloques con al menos 2 registros, en orden', () => {
  const bloque = (titulo: string, bpm: number | null) => ({ titulo, segundos: 60, bpm }) as Sesion['bloques'][number];
  const ses = [
    sesion(sumarDias(HOY, -1), 10, { bloques: [bloque('Escala de Do', 90), bloque('Solo', 100)] }),
    sesion(HOY, 10, { bloques: [bloque('Escala de Do ', 96), bloque('Sin metrónomo', null)] }),
  ];
  const r = evolucionTempo(ses);
  assert.equal(r.length, 1);
  assert.equal(r[0].titulo, 'Escala de Do');
  assert.deepEqual(
    r[0].puntos.map(p => p.bpm),
    [90, 96]
  );
});

test('variacion devuelve null sin base y el porcentaje si la hay', () => {
  assert.equal(variacion(30, 0), null);
  assert.equal(variacion(150, 100), 50);
  assert.equal(variacion(50, 100), -50);
});
