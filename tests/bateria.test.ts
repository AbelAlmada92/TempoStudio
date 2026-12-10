import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESTILOS_BATERIA,
  INSTRUMENTOS_BATERIA,
  adaptarPasos,
  bateriaInicial,
  patronDeEstilo,
} from '../src/app/services/estudio/bateria';

test('rock: 16 semicorcheas, bombo en 1 y 3, caja en 2 y 4', () => {
  const { pasos, notas } = patronDeEstilo('rock');
  assert.equal(pasos, 16);
  assert.equal(notas.bombo[0], 1);
  assert.equal(notas.bombo[8], 1);
  assert.equal(notas.caja[4], 1);
  assert.equal(notas.caja[12], 1);
  assert.equal(notas.caja[0], 0);
});

test('todos los estilos tienen todos los instrumentos y el largo de su compás', () => {
  for (const e of ESTILOS_BATERIA) {
    const { pasos, notas } = patronDeEstilo(e.id);
    assert.equal(pasos, e.pulsos * 4, e.id);
    for (const i of INSTRUMENTOS_BATERIA) {
      assert.equal(notas[i.id].length, pasos, `${e.id}/${i.id}`);
      assert.ok(notas[i.id].every(v => v === 0 || v === 0.5 || v === 1), `${e.id}/${i.id}`);
    }
  }
});

test('el vals es en 3/4', () => {
  assert.equal(patronDeEstilo('vals').pasos, 12);
});

test('un estilo desconocido cae en rock', () => {
  assert.deepEqual(patronDeEstilo('no-existe'), patronDeEstilo('rock'));
});

test('adaptarPasos recorta al pasar a 3/4 y completa con silencio al volver a 4/4', () => {
  const b = bateriaInicial();
  const corto = adaptarPasos(b, 12);
  assert.equal(corto.pasos, 12);
  assert.deepEqual(corto.notas.bombo, b.notas.bombo.slice(0, 12));
  const largo = adaptarPasos(corto, 16);
  assert.equal(largo.notas.hihat.length, 16);
  assert.deepEqual(largo.notas.hihat.slice(12), [0, 0, 0, 0]);
});

test('adaptarPasos no copia si no cambia el largo', () => {
  const b = bateriaInicial();
  assert.equal(adaptarPasos(b, b.pasos), b);
});
