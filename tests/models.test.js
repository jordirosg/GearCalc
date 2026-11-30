import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { llegirCsv, llegirModels } from '../js/models.js';

const CAP = 'id,ref,center,gear1_pinion,gear1_wheel,module,gear2_pinion,gear2_wheel,module';

test('CSV: cometes, comes, espais, línies buides i salts de línia', () => {
  assert.deepEqual(llegirCsv('a, b ,"2,25"\r\n,,\r\n"di ""x""",,z'), [['a', 'b', '2,25'], ['di "x"', '', 'z']]);
  assert.deepEqual(llegirCsv('a,b\nc,\n'), [['a', 'b'], ['c', '']]);
  assert.deepEqual(llegirCsv(''), []);
  assert.throws(() => llegirCsv('a,"sense tancar'), /CSV/);
});

test('CSV: separador ; amb decimals amb coma, amb cometes o sense', () => {
  assert.deepEqual(llegirCsv('a;b;c\r\n2,25;"2,5";\r\n;;\r\n"x;y";;z'), [['a', 'b', 'c'], ['2,25', '2,5', ''], ['x;y', '', 'z']]);
  const csv = `${CAP}\n1,P,43,10,26,"2,25",13,21,`;
  const ambPuntIComa = `${CAP.replaceAll(',', ';')}\n1;P;43;10;26;2,25;13;21;`;
  assert.deepEqual(llegirModels(ambPuntIComa), llegirModels(csv));
});

test('models: coma decimal, marxes inexistents i mòdul deduït', () => {
  const [p, q] = llegirModels(`${CAP}\n1,P ,43,10,26,"2,25",13,21, \n2,Q,41.5,12,70,1,,,1\n,,,,,,,,`);
  assert.equal(p.nom, 'P');
  assert.equal(p.a, 43);
  assert.deepEqual(p.marxes, [
    { marxa: 1, z1: 10, z2: 26, m: 2.25, mDeduit: false, completa: true },
    { marxa: 2, z1: 13, z2: 21, m: 2.25, mDeduit: true, completa: true },
  ]);
  assert.equal(q.a, 41.5);
  assert.equal(q.marxes.length, 1);
});

test('models: el mòdul només es dedueix si és únic, i es detecten les marxes incompletes', () => {
  const [p] = llegirModels(`${CAP},gear3_pinion,gear3_wheel,module\n1,P,43,10,26,2,13,21,"2,25",17,19,`);
  assert.deepEqual(p.marxes.map((g) => [g.m, g.completa]), [[2, true], [2.25, true], [null, false]]);
  // sense z2 i mòdul incorrecte; sense a; z1 no enter
  const [q, r, s] = llegirModels(`${CAP}\n1,Q,43,10,,2,13,21,x\n2,R,,10,26,2,,,\n3,S,43,10.5,26,2,,,`);
  assert.deepEqual(q.marxes.map((g) => g.completa), [false, false]);
  assert.equal(r.marxes[0].completa, false);
  assert.equal(s.marxes[0].completa, false);
});

test('models: error si falten columnes', () => {
  assert.throws(() => llegirModels(''), /columnes/);
  assert.throws(() => llegirModels('ref;center;gear1_pinion\nP;43;10'), /columnes/);
  assert.throws(() => llegirModels(CAP.replaceAll(',', '\t')), /columnes/);
});

test('models.csv: es llegeix i totes les marxes es poden copiar', () => {
  const models = llegirModels(readFileSync(new URL('../models.csv', import.meta.url), 'utf8'));
  assert.ok(models.length > 0);
  for (const { nom, marxes } of models) {
    for (const g of marxes) assert.ok(g.completa, `${nom}, marxa ${g.marxa}`);
  }
});
