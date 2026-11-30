import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  configPerDefecte, normalitzarConfig, temaEfectiu, colorsTema, separarHex, unirHex, colorBrut, COLORS_TEMA, flexioValid,
  capacitatValid, aplicarMaterial,
} from '../js/configuracio.js';

test('configuració per defecte: joc 0,150 i valors inicials', () => {
  const c = configPerDefecte();
  assert.deepEqual(c.valors, { z1: 17, z2: 40, m: 2, a: 58, perfil: 'A', joc: 0.15 });
  assert.equal(c.tema, 'sistema');
  c.valors.z1 = 99; // còpia independent
  assert.equal(configPerDefecte().valors.z1, 17);
});

test('normalitzar: descarta valors incorrectes i conserva els bons', () => {
  const c = normalitzarConfig({
    valors: { z1: 4, z2: 33, m: -1, a: 70.5, perfil: 'X', joc: 0.2 },
    tema: 'fosc',
    colors: { clar: { pinyo: '#AABBCC', roda: 'vermell', desconegut: '#000000' }, fosc: null },
  });
  assert.deepEqual(c.valors, { z1: 17, z2: 33, m: 2, a: 70.5, perfil: 'A', joc: 0.2 });
  assert.equal(c.tema, 'fosc');
  assert.deepEqual(c.colors, { clar: { pinyo: '#aabbcc' }, fosc: {} });
  assert.deepEqual(normalitzarConfig(null), configPerDefecte());
  assert.equal(normalitzarConfig({ valors: { perfil: 'S' } }).valors.perfil, 'S');
  assert.equal(normalitzarConfig({ tema: 'rosa' }).tema, 'sistema');
});

test('flexió: valors per defecte i validació', () => {
  const defecte = { sigmaFlim1: 425, sigmaFlim2: 425, corbaYN: 'limitat', saMin: 0.3 };
  assert.deepEqual(configPerDefecte().flexio, defecte);
  assert.deepEqual(normalitzarConfig({ valors: { z1: 20 } }).flexio, defecte); // configuració antiga
  const c = normalitzarConfig({
    flexio: { sigmaFlim1: 430, sigmaFlim2: 0, corbaYN: 'durabilitat', saMin: 0, altre: 1 },
  });
  assert.deepEqual(c.flexio, { ...defecte, sigmaFlim1: 430, corbaYN: 'durabilitat', saMin: 0 });
  assert.equal(flexioValid('corbaYN', 'x'), false);
  assert.equal(flexioValid('saMin', -0.1), false);
});

test('capacitat: valors per defecte i validació', () => {
  const defecte = configPerDefecte().capacitat;
  for (const [k, v] of Object.entries(defecte)) assert.ok(capacitatValid(k, v), k);
  assert.deepEqual([defecte.b1, defecte.b2, defecte.KA, defecte.Kbeta, defecte.Kalpha], [null, null, 1.25, 1.3, 1]);
  assert.deepEqual([defecte.SHmin, defecte.SFmin, defecte.Qv, defecte.T1], [1, 1.4, 8, null]);
  assert.equal(defecte.hores, 100000 / 100); // 100 000 km a 100 km/h
  assert.deepEqual([defecte.material1, defecte.material2, defecte.us], ['cementat', 'cementat', 100]);
  assert.deepEqual([capacitatValid('us', 12.5), capacitatValid('us', 0), capacitatValid('us', 101)], [true, false, false]);
  // el material per defecte té els valors de MATERIALS
  const c0 = configPerDefecte();
  for (const i of [1, 2]) aplicarMaterial(c0, i, defecte[`material${i}`]);
  assert.deepEqual(c0, configPerDefecte());
  assert.equal(defecte.n1, 6000 / 3); // motor a 6000 rpm i reducció primària de 3
  assert.deepEqual([capacitatValid('T1', 12.5), capacitatValid('T1', 0)], [true, false]);
  const incorrectes = [
    ['b1', 0], ['b1', undefined], ['n1', null], ['hores', -1], ['KA', 0.9], ['Qv', 12], ['Qv', 7.5],
    ['nu1', 0.5], ['E2', 0], ['material1', 'toString'], ['tipusAcer2', 'manual'], ['sigmaHlim1', '730'],
  ];
  for (const [k, v] of incorrectes) assert.equal(capacitatValid(k, v), false, `${k} = ${v}`);
  const c = normalitzarConfig({ capacitat: { b1: 25, b2: null, n1: -5, us: 0, Qv: 10, altre: 1 } });
  assert.deepEqual(c.capacitat, { ...defecte, b1: 25, Qv: 10 });
});

test('capacitat: materials típics i manual', () => {
  const desarILlegir = (c) => normalitzarConfig(JSON.parse(JSON.stringify(c)));
  const c = configPerDefecte();
  aplicarMaterial(c, 1, 'bonificat');
  assert.deepEqual([c.capacitat.sigmaHlim1, c.flexio.sigmaFlim1, c.capacitat.tipusAcer1], [730, 300, 'bonificat']);
  assert.deepEqual([c.capacitat.sigmaHlim2, c.flexio.sigmaFlim2], [1500, 425]); // la roda no canvia
  assert.deepEqual(desarILlegir(c), c);

  aplicarMaterial(c, 1, 'manual');
  Object.assign(c.capacitat, { sigmaHlim1: 1400, E1: 200000 });
  c.flexio.sigmaFlim1 = 410;
  assert.deepEqual(desarILlegir(c), c);
});

test('capacitat: una configuració anterior conserva el seu σ_Flim', () => {
  const c = normalitzarConfig({ flexio: { sigmaFlim1: 430, sigmaFlim2: 300, milionsN2: 5 } });
  assert.deepEqual([c.flexio.sigmaFlim1, c.flexio.sigmaFlim2], [430, 300]);
  const { material1, tipusAcer1, sigmaHlim1, material2, sigmaHlim2 } = c.capacitat;
  assert.deepEqual([material1, tipusAcer1, sigmaHlim1], ['manual', 'cementat', null]);
  assert.deepEqual([material2, sigmaHlim2], ['bonificat', 730]);
  assert.deepEqual(normalitzarConfig(JSON.parse(JSON.stringify(c))), c);
});

test('tema efectiu i colors amb canvis de l\'usuari', () => {
  assert.equal(temaEfectiu('sistema', true), 'fosc');
  assert.equal(temaEfectiu('sistema', false), 'clar');
  assert.equal(temaEfectiu('clar', true), 'clar');
  const c = normalitzarConfig({ colors: { fosc: { roda: '#112233' } } });
  assert.equal(colorsTema(c, 'fosc').roda, '#112233');
  assert.equal(colorsTema(c, 'fosc').pinyo, COLORS_TEMA.fosc.pinyo);
  assert.equal(colorsTema(c, 'clar').roda, COLORS_TEMA.clar.roda);
});

test('colors hexadecimals amb opacitat', () => {
  assert.deepEqual(separarHex('#2F6FD0'), { color: '#2f6fd0', opacitat: 1 });
  const { color, opacitat } = separarHex('#2f6fd080');
  assert.equal(color, '#2f6fd0');
  assert.ok(Math.abs(opacitat - 128 / 255) < 1e-12);
  assert.equal(unirHex('#2f6fd0', 1), '#2f6fd0');
  assert.equal(unirHex('#2f6fd0', 0), '#2f6fd000');
  assert.equal(unirHex('#2f6fd0', 0.5), '#2f6fd080');
  assert.equal(colorBrut('#2f6fd029'), unirHex('#2f6fd0', (2 * 0x29) / 255));
  assert.equal(colorBrut('#2f6fd0'), '#2f6fd0');
});
