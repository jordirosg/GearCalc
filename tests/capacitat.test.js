import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MATERIALS, TIPUS_ACER, ciclesVida, ampladaEfectiva } from '../js/capacitat.js';
import { configPerDefecte } from '../js/configuracio.js';
import { parametresParella } from '../js/geometry.js';
import { equilibriFlexio } from '../js/flexio.js';

test('cicles de vida', () => {
  assert.deepEqual(ciclesVida({ z1: 20, z2: 40, n1: 1500, hores: 10000 }), [9e8, 4.5e8]);
});

test('amplada efectiva', () => {
  assert.equal(ampladaEfectiva(25, null), 25);
  assert.equal(ampladaEfectiva(25, 22), 22);
  assert.equal(ampladaEfectiva(25, 30), 25);
  assert.equal(ampladaEfectiva(null, 30), null);
});

test('els materials típics tenen un tipus d\'acer conegut', () => {
  for (const { tipusAcer } of Object.values(MATERIALS)) assert.ok(TIPUS_ACER.includes(tipusAcer));
});

test('n₁ i hores per defecte no canvien el repartiment inicial (abans, N₂ = 10⁸)', () => {
  const { valors, flexio, capacitat } = configPerDefecte();
  const p = parametresParella(valors);
  const [, N2] = ciclesVida({ ...valors, ...capacitat });
  const x1 = (N) => equilibriFlexio(p, { ...flexio, N2: N }).x1;
  assert.ok(Math.abs(x1(N2) - x1(1e8)) < 1e-9);
});
