import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERFILS, calcularParella, parametresParella } from '../js/geometry.js';
import {
  factorVida, tensionsAdmissibles, flexioParella, equilibriFlexio, corbesFlexio, zonaAdmissible, repartimentFlexio,
} from '../js/flexio.js';

const aprop = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≠ ${b} (tol ${tol})`);
const ACER = { sigmaFlim1: 300, sigmaFlim2: 300, N2: 1e8, corbaYN: 'limitat' };

test('factor de vida Y_N', () => {
  for (const corba of ['limitat', 'durabilitat']) {
    assert.equal(factorVida(500, corba), 2.5);
    aprop(factorVida(3e6, corba), 1, 1e-12);
    aprop(factorVida(3e5, corba), 10 ** 0.115, 1e-12);
  }
  aprop(factorVida(3e8, 'limitat'), 100 ** -0.02, 1e-12);
  assert.equal(factorVida(3e8, 'durabilitat'), 1);
  assert.equal(factorVida(500, 'cap'), 1);
});

test('factor de vida Y_N segons el tipus d\'acer', () => {
  assert.equal(factorVida(1e4, 'limitat', 'bonificat'), 2.5);
  aprop(factorVida(3e5, 'limitat', 'bonificat'), 10 ** 0.16, 1e-12);
  assert.equal(factorVida(1e3, 'limitat', 'nitrurat'), 1.6);
  aprop(factorVida(3e5, 'limitat', 'nitrurat'), 10 ** 0.059, 1e-12);
  for (const tipus of ['bonificat', 'nitrurat', 'cementat']) {
    aprop(factorVida(3e6, 'limitat', tipus), 1, 1e-12, tipus);
    aprop(factorVida(3e8, 'limitat', tipus), 100 ** -0.02, 1e-12, tipus); // vida llarga: igual per a tots
    let previ = Infinity; // mai no augmenta amb els cicles
    for (let e = 2; e <= 10; e += 0.01) {
      const YN = factorVida(10 ** e, 'limitat', tipus);
      assert.ok(YN <= previ, `${tipus}, N = 10^${e}`);
      previ = YN;
    }
  }
  // cada roda, amb la corba del seu acer
  const [s1, s2] = tensionsAdmissibles(20, 20, { ...ACER, N2: 3e5, tipusAcer1: 'bonificat', tipusAcer2: 'nitrurat' });
  aprop(s1 / s2, 10 ** (0.16 - 0.059), 1e-12);
});

test('el pinyó fa més cicles que la roda', () => {
  const [s1, s2] = tensionsAdmissibles(11, 26, ACER);
  aprop(s1 / s2, (26 / 11) ** -0.02, 1e-12);
});

// valors de referència calculats amb el codi de «Equilibri de flexió.html» (no té joc)
test('sense joc, l\'equilibri coincideix amb «Equilibri de flexió»', () => {
  const p = calcularParella({ z1: 11, z2: 26, m: 2.25, a: 43, perfil: 'A' });
  aprop(p.sumaX, 0.6798357226080023, 1e-12);
  aprop(equilibriFlexio(p, ACER).x1, 0.4645988268105219, 1e-9, 'dany limitat');
  aprop(equilibriFlexio(p, { ...ACER, corbaYN: 'durabilitat' }).x1, 0.43343570603781123, 1e-9, 'durabilitat');
  aprop(equilibriFlexio(p, { ...ACER, corbaYN: 'cap' }).x1, 0.43343570603781123, 1e-9, 'sense fatiga');

  const e = equilibriFlexio(calcularParella({ z1: 17, z2: 40, m: 2, a: 58 }), ACER);
  aprop(e.x1, 0.32794435253298493, 1e-9);
  aprop(e.epsilonAlpha, 1.455452664664755, 1e-9);
  const [f1, f2] = e.factors;
  aprop(f1.YF, 1.4477908981992758, 1e-8);
  aprop(f1.YS, 2.019600316852981, 1e-8);
  aprop(f1.sF, 2.0858544738896363, 1e-8);
  aprop(f1.hFe, 1.0806660698099948, 1e-8);
  aprop(f1.rhoF, 0.47133514608087274, 1e-8);
  aprop(f2.YF * f2.YS, 2.974428225174885, 1e-8);
});

test('la relació s_b1 / s_b2 de l\'equilibri dona la mateixa parella (perfils i joc)', () => {
  for (const perfil of Object.keys(PERFILS)) {
    for (const joc of [0, 0.15]) {
      const entrada = { z1: 13, z2: 31, m: 2, a: 44.8, perfil, joc };
      const e = equilibriFlexio(calcularParella(entrada), ACER);
      aprop(e.relacioSF, 1, 1e-9, 'S_F1 / S_F2');
      const p = calcularParella({ ...entrada, relacio: e.relacio });
      aprop(p.rodes[0].x, e.x1, 1e-9, 'x1');
      aprop(p.rodes[1].x, e.x2, 1e-9, 'x2');
      aprop(p.epsilonAlpha, e.epsilonAlpha, 1e-9, 'ε_α'); // mateixos diàmetres de cap
    }
  }
});

test('l\'equilibri no depèn del repartiment de partida', () => {
  const entrada = { z1: 17, z2: 40, m: 2, a: 58, joc: 0.15 };
  const x1 = [0.7, 1, 1.5].map((relacio) => equilibriFlexio(calcularParella({ ...entrada, relacio }), ACER).x1);
  aprop(x1[0], x1[1], 1e-12);
  aprop(x1[2], x1[1], 1e-12);
});

test('l\'equilibri es pot calcular sense tallar les dents', () => {
  const entrada = { z1: 8, z2: 60, m: 2, a: 69, joc: 0.15 };
  const e = equilibriFlexio(parametresParella(entrada), ACER);
  aprop(e.relacioSF, 1, 1e-9);
  const p = calcularParella({ ...entrada, relacio: e.relacio });
  aprop(p.rodes[0].x, e.x1, 1e-9);
  assert.equal(equilibriFlexio(p, ACER).x1, e.x1); // mateix resultat amb la parella calculada
});

test('més desplaçament reforça el pinyó, i un pinyó més resistent en necessita menys', () => {
  const p = calcularParella({ z1: 17, z2: 40, m: 2, a: 58, joc: 0.15 });
  const { x1 } = equilibriFlexio(p, ACER);
  assert.ok(flexioParella(p, x1 + 0.1, [300, 300]).relacioSF > flexioParella(p, x1, [300, 300]).relacioSF);
  assert.ok(equilibriFlexio(p, { ...ACER, sigmaFlim1: 330 }).x1 < x1);
});

test('rodes iguals: repartiment a parts iguals', () => {
  const e = equilibriFlexio(calcularParella({ z1: 20, z2: 20, m: 1, a: 20.3, joc: 0.05 }), ACER);
  aprop(e.x1, e.x2, 1e-9);
  aprop(e.relacio, 1, 1e-9);
});

test('sense equilibri possible retorna null', () => {
  const p = calcularParella({ z1: 17, z2: 40, m: 2, a: 58 });
  assert.equal(equilibriFlexio(p, { ...ACER, sigmaFlim1: 3000 }), null);
});

test('repartiment: dins la zona admissible, és l\'equilibri', () => {
  for (const entrada of [{ z1: 11, z2: 26, m: 2.25, a: 43 }, { z1: 17, z2: 40, m: 2, a: 58, joc: 0.15 }]) {
    const p = parametresParella(entrada);
    const r = repartimentFlexio(p, ACER, 0.3);
    assert.equal(r.punt.x1, equilibriFlexio(p, ACER).x1);
    assert.deepEqual(r.motius, []);
  }
});

test('repartiment: fora de la zona admissible, el límit més proper i sense avisos', () => {
  const base = { z1: 17, z2: 40, m: 2, a: 58, joc: 0.15 };
  const casos = [
    [base, { sigmaFlim1: 425 }, 0.3, ['soscavament del pinyó']],
    [base, { sigmaFlim1: 200 }, 0.6, ['cap prim del pinyó']],
    [{ z1: 40, z2: 17, m: 2, a: 58, joc: 0.15 }, { sigmaFlim2: 425 }, 0.3, ['soscavament de la roda']],
    [{ z1: 40, z2: 17, m: 2, a: 58, joc: 0.15 }, { sigmaFlim2: 200 }, 0.6, ['cap prim de la roda']],
  ];
  for (const [entrada, canvis, saMin, motius] of casos) {
    const material = { ...ACER, ...canvis };
    const p = parametresParella(entrada);
    const { punt, equilibri, zona, motius: obtinguts } = repartimentFlexio(p, material, saMin);
    const cas = motius.join();
    assert.deepEqual(obtinguts, motius);
    assert.ok(equilibri.x1 < zona[0] || equilibri.x1 > zona[1], cas);
    aprop(punt.x1, equilibri.x1 < zona[0] ? zona[0] : zona[1], 2e-6, cas);
    // com ho fa la interfície: passant pel logaritme del lliscador
    const avisos = (q) => calcularParella({ ...entrada, saMin, relacio: 2 ** Number(String(Math.log2(q.relacio))) }).avisos;
    assert.deepEqual(avisos(punt), [], cas);
    assert.ok(avisos(equilibri).length > 0, cas); // sense limitar, hi ha avisos
    // és el repartiment admissible que més carrega suporta la roda més feble
    const sigmaFP = tensionsAdmissibles(entrada.z1, entrada.z2, material);
    for (let i = 0; i <= 20; i++) {
      const q = flexioParella(p, zona[0] + ((zona[1] - zona[0]) * i) / 20, sigmaFP);
      assert.ok(Math.max(...q.carrega) >= Math.max(...punt.carrega) - 1e-4, cas);
    }
  }
});

test('repartiment: sense zona admissible no es limita, i sense equilibri retorna null', () => {
  const p = parametresParella({ z1: 11, z2: 11, m: 2, a: 22 }); // Σx = 0: sempre hi ha soscavament
  assert.equal(zonaAdmissible(p, 0.3), null);
  const r = repartimentFlexio(p, ACER, 0.3);
  assert.equal(r.punt.x1, equilibriFlexio(p, ACER).x1);
  assert.deepEqual([r.zona, r.motius], [null, []]);

  const q = parametresParella({ z1: 17, z2: 40, m: 2, a: 58 });
  const extrem = { ...ACER, sigmaFlim1: 30000 };
  assert.equal(equilibriFlexio(q, extrem), null);
  assert.equal(repartimentFlexio(q, extrem, 0.3), null);
});

test('corbes: es creuen a l\'equilibri i coincideixen amb la parella actual', () => {
  const p = calcularParella({ z1: 11, z2: 26, m: 2.25, a: 43, joc: 0.15, relacio: 1.1 });
  const c = corbesFlexio(p, ACER, 0.3);
  aprop(c.equilibri.carrega[0], c.equilibri.carrega[1], 1e-8);
  aprop(c.actual.x1, p.rodes[0].x, 1e-12);
  aprop(c.actual.relacioSF, c.actual.carrega[1] / c.actual.carrega[0], 1e-12);
  for (const i of [0, 1]) aprop(c.actual.sa[i], p.rodes[i].sa / p.rodes[i].m, 1e-9, 's_a');
  // abans de l'equilibri el pinyó va més carregat que la roda; després, menys
  for (const q of c.punts) assert.equal(q.carrega[0] > q.carrega[1], q.x1 < c.equilibri.x1);
  assert.ok(c.xMin < c.equilibri.x1 && c.equilibri.x1 < c.xMax);
});

test('corbes: la zona admissible acaba on avisa calcularParella', () => {
  const entrada = { z1: 11, z2: 26, m: 2.25, a: 43 };
  const p = calcularParella(entrada);
  const { admissible: [inici, final] } = corbesFlexio(p, ACER, 0.3);
  aprop(inici, p.rodes[0].xMin, 1e-12); // soscavament del pinyó
  aprop(flexioParella(p, final, [1, 1]).sa[0], 0.3, 1e-9); // cap prim del pinyó
  const avisos = (x1) => calcularParella({ ...entrada, relacio: flexioParella(p, x1, [1, 1]).relacio }).avisos;
  assert.deepEqual(avisos(inici + 0.01), []);
  assert.deepEqual(avisos(final - 0.01), []);
  assert.match(avisos(inici - 0.01)[0].text, /soscavament/);
  assert.match(avisos(final + 0.01)[0].text, /gruix al cap/);
  assert.equal(corbesFlexio(p, ACER, 2).admissible, null);
});
