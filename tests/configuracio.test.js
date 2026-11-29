import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  configPerDefecte, normalitzarConfig, temaEfectiu, colorsTema, separarHex, unirHex, colorBrut, COLORS_TEMA, flexioValid,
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

test('material i fatiga: valors per defecte i validació', () => {
  const defecte = { sigmaFlim1: 300, sigmaFlim2: 300, milionsN2: 100, corbaYN: 'limitat', saMin: 0.3 };
  assert.deepEqual(configPerDefecte().flexio, defecte);
  assert.deepEqual(normalitzarConfig({ valors: { z1: 20 } }).flexio, defecte); // configuració antiga
  const c = normalitzarConfig({
    flexio: { sigmaFlim1: 430, sigmaFlim2: 0, milionsN2: '5', corbaYN: 'durabilitat', saMin: 0, altre: 1 },
  });
  assert.deepEqual(c.flexio, { ...defecte, sigmaFlim1: 430, corbaYN: 'durabilitat', saMin: 0 });
  assert.equal(flexioValid('corbaYN', 'x'), false);
  assert.equal(flexioValid('saMin', -0.1), false);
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
