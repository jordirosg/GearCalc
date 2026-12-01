import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { llegirModels, parellVelocitatPinyo } from '../js/models.js';
import { potencia } from '../js/capacitat.js';

const MODEL = { nom: 'P', a: 43, marxes: [{ z1: 10, z2: 26, m: 2.25 }, { z1: 13, z2: 21, m: 2.5 }] };
const llegir = (...models) => llegirModels(JSON.stringify(models));
const ambMarxa = (canvi) => ({ ...MODEL, marxes: [MODEL.marxes[0], { ...MODEL.marxes[1], ...canvi }] });

test('models: es llegeixen en el mateix ordre', () => {
  assert.deepEqual(llegir(MODEL, { ...MODEL, nom: 'Q' }), [MODEL, { ...MODEL, nom: 'Q' }]);
});

test('models: error si el fitxer no és vàlid o és buit', () => {
  assert.throws(() => llegirModels('ref;center\nP;43'), /JSON/);
  for (const text of ['[]', '{}', 'null']) assert.throws(() => llegirModels(text), /cap model/);
});

test("models: l'error indica el model i la marxa", () => {
  assert.throws(() => llegir(MODEL, { ...MODEL, nom: ' ' }), /model número 2/);
  assert.throws(() => llegir(null), /model número 1/);
  for (const a of [0, '43', undefined]) assert.throws(() => llegir({ ...MODEL, a }), /^Error: P: .*\(a\)/);
  for (const marxes of [[], undefined]) assert.throws(() => llegir({ ...MODEL, marxes }), /P: no té cap marxa/);
  for (const canvi of [{ z1: 4 }, { z1: 13.5 }, { z2: '21' }, { z2: undefined }, { m: 0 }, { m: '2,5' }, { m: undefined }]) {
    assert.throws(() => llegir(ambMarxa(canvi)), /P, 2a marxa/, JSON.stringify(canvi));
  }
  assert.throws(() => llegir({ ...MODEL, marxes: [null] }), /P, 1a marxa/);
});

test("models: el % d'ús (tpc) és opcional, i ha de ser més gran que 0 i com a màxim 100", () => {
  for (const tpc of [0.5, 35, 100]) assert.equal(llegir(ambMarxa({ tpc }))[0].marxes[1].tpc, tpc);
  assert.equal(llegir(MODEL)[0].marxes[1].tpc, undefined);
  for (const tpc of [0, -5, 101, '35', null]) assert.throws(() => llegir(ambMarxa({ tpc })), /P, 2a marxa: tpc/, String(tpc));
});

test('models: pot, t i rp són opcionals; pot i t han de ser més grans que 0, i rp, més gran que 1', () => {
  const motor = { pot: 13.32, t: 22.71, rp: 2.65 };
  assert.deepEqual(llegir({ ...MODEL, ...motor }), [{ ...MODEL, ...motor }]);
  for (const k of ['pot', 't', 'rp']) {
    for (const v of [0, -5, '22.71', null]) {
      assert.throws(() => llegir({ ...MODEL, [k]: v }), new RegExp(`^Error: P: .*\\(${k}\\)`), `${k} = ${v}`);
    }
  }
  for (const rp of [0.377, 1]) assert.throws(() => llegir({ ...MODEL, rp }), /\(rp\)/, String(rp));
});

test("models: T1 i n1 a l'eix del pinyó, només si hi ha pot, t i rp", () => {
  const motor = { pot: 13.32, t: 22.71, rp: 2.65 };
  assert.deepEqual(parellVelocitatPinyo(motor), { T1: 60.18, n1: 2114 });
  for (const k of ['pot', 't', 'rp']) assert.equal(parellVelocitatPinyo({ ...motor, [k]: undefined }), null);
});

test('models.json: tots els models tenen T1 i n1, amb la potència del motor', () => {
  for (const model of llegirModels(readFileSync(new URL('../models.json', import.meta.url), 'utf8'))) {
    const r = parellVelocitatPinyo(model);
    assert.ok(r, model.nom);
    assert.ok(Math.abs(potencia(r.T1, r.n1) / model.pot - 1) < 1e-3, model.nom);
  }
});

test("models.json: els % d'ús de cada model sumen 100, o no n'hi ha cap", () => {
  for (const { nom, marxes } of llegirModels(readFileSync(new URL('../models.json', import.meta.url), 'utf8'))) {
    if (marxes.every(({ tpc }) => tpc === undefined)) continue;
    const suma = marxes.reduce((s, { tpc }) => s + tpc, 0); // NaN si en falta algun
    assert.ok(Math.abs(suma - 100) < 1e-9, `${nom}: ${suma}`);
  }
});

test('models.json: és vàlid, sense noms repetits, i amb a = 43 el mòdul correspon a la suma de dents', () => {
  const models = llegirModels(readFileSync(new URL('../models.json', import.meta.url), 'utf8'));
  assert.equal(new Set(models.map(({ nom }) => nom)).size, models.length);
  const modul = (suma) => {
    if (suma >= 40 && suma <= 43) return 2;
    if (suma >= 36 && suma <= 38) return 2.25;
    if (suma >= 32 && suma <= 34) return 2.5;
    return null;
  };
  for (const { nom, marxes } of models.filter(({ a }) => a === 43)) {
    marxes.forEach(({ z1, z2, m }, i) => assert.equal(m, modul(z1 + z2), `${nom}, ${i + 1}a marxa`));
  }
});
