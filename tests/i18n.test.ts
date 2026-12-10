import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import en from '../src/app/i18n/en';
import pt from '../src/app/i18n/pt';
import fr from '../src/app/i18n/fr';

/**
 * Cobertura de traducciones: junta los textos que la app pasa por `t` (pipe y función)
 * y los textos de catálogos, y verifica que estén en cada diccionario con los mismos {parámetros}.
 */

const RAIZ = join(process.cwd(), 'src', 'app');
const LIT = String.raw`'((?:[^'\\]|\\.)*)'`;
const LETRA = /[A-Za-zÁÉÍÓÚáéíóúñÑ]/;

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}

function extraer(): Map<string, string> {
  const claves = new Map<string, string>();
  const agregar = (k: string, origen: string) => {
    k = k.replace(/\\'/g, "'");
    if (LETRA.test(k) && !claves.has(k)) claves.set(k, origen);
  };
  /** Literales de una expresión, salvo los que se comparan (`modo() === 'semana'` es un id, no un texto). */
  const literales = (txt: string) =>
    [...txt.matchAll(new RegExp(LIT, 'g'))]
      .filter(m => !/[=!]==\s*$/.test(txt.slice(0, m.index)))
      .map(m => m[1]);
  /** Literales de la sub-expresión que va justo antes de cada `| t`. */
  const antesDelPipe = (expr: string, origen: string) => {
    const partes = expr.split(/\|\s*t\b/);
    for (const p of partes.slice(0, -1)) for (const l of literales(p.split('|').pop()!)) agregar(l, origen);
  };
  const plantilla = (txt: string, origen: string) => {
    for (const m of txt.matchAll(/\{\{([\s\S]*?)\}\}/g)) antesDelPipe(m[1], origen);
    for (const m of txt.matchAll(/="([^"]*\|\s*t\b[^"]*)"/g)) antesDelPipe(m[1], origen);
  };

  for (const p of archivos(RAIZ)) {
    const rel = relative(RAIZ, p).split(sep).join('/');
    const s = readFileSync(p, 'utf8');
    if (p.endsWith('.html')) {
      plantilla(s, rel);
      continue;
    }
    if (!p.endsWith('.ts') || rel.startsWith('i18n/') || p.endsWith('.spec.ts')) continue;
    for (const m of s.matchAll(/template:\s*`([\s\S]*?)`/g)) plantilla(m[1], rel);
    for (const m of s.matchAll(new RegExp(String.raw`\bt\(\s*` + LIT, 'g'))) agregar(m[1], rel);
    for (const m of s.matchAll(/\bt\(\s*\{([^}]*)\}\[/g))
      for (const l of m[1].matchAll(new RegExp(String.raw`:\s*` + LIT, 'g'))) agregar(l[1], rel);
    for (const m of s.matchAll(new RegExp(String.raw`(?:notify\.(?:ok|error|info)|conDeshacer)\(\s*` + LIT, 'g')))
      agregar(m[1], rel);
    for (const m of s.matchAll(new RegExp(String.raw`notify\.(?:ok|error|info)\(\s*[^;]*?\?\s*` + LIT + String.raw`\s*:\s*` + LIT, 'g'))) {
      agregar(m[1], rel);
      agregar(m[2], rel);
    }
    // Textos de datos que las plantillas muestran con `| t`.
    for (const m of s.matchAll(new RegExp(String.raw`\b(?:nombre|titulo|texto|corto|descripcion|fase|label|etiqueta)\s*:\s*` + LIT, 'g')))
      agregar(m[1], rel);
    if (rel.startsWith('services/auth')) for (const m of s.matchAll(new RegExp(String.raw`return\s+` + LIT + ';', 'g'))) agregar(m[1], rel);
    for (const lista of ['FRASES', 'NOMBRE_FASE', 'nombresAcento']) {
      const m = s.match(new RegExp(lista + String.raw`[^=]*=\s*[\[{]([\s\S]*?)[\]}];`));
      if (m) for (const l of literales(m[1])) agregar(l, rel);
    }
  }
  return claves;
}

const parametros = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
const claves = extraer();

test('se encuentran los textos de la app', () => {
  assert.ok(claves.size > 500, `solo se encontraron ${claves.size} textos`);
  assert.ok(claves.has('Metrónomo'));
  assert.ok(claves.has('Llevás {n} pomodoros.'));
});

for (const [nombre, dic] of [['en', en], ['pt', pt], ['fr', fr]] as const) {
  test(`${nombre}: tiene todas las traducciones`, () => {
    const faltan = [...claves].filter(([k]) => !(k in dic)).map(([k, o]) => `${o}: ${k}`);
    assert.deepEqual(faltan, []);
  });

  test(`${nombre}: respeta los {parámetros}`, () => {
    const mal = Object.entries(dic)
      .filter(([k, v]) => parametros(k) !== parametros(v))
      .map(([k, v]) => `${k} → ${v}`);
    assert.deepEqual(mal, []);
  });

  test(`${nombre}: no tiene traducciones vacías ni sobrantes`, () => {
    const vacias = Object.entries(dic).filter(([, v]) => !v.trim()).map(([k]) => k);
    assert.deepEqual(vacias, []);
    const sobrantes = Object.keys(dic).filter(k => !claves.has(k));
    assert.deepEqual(sobrantes, []);
  });
}
