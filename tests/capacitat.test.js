import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS, TIPUS_ACER, ciclesVida, ampladaEfectiva, capacitatFlexio,
  factorVidaPitting, factorElasticitat, capacitatPitting,
} from '../js/capacitat.js';
import { configPerDefecte } from '../js/configuracio.js';
import {
  PERFILS, calcularParella, parametresParella, gruixBase, dadesCremallera, puntTrocoide,
} from '../js/geometry.js';
import { equilibriFlexio, factorsFlexio } from '../js/flexio.js';

const aprop = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≠ ${b} (tol ${tol})`);

/** Parella amb el desplaçament de generació x₁ indicat. */
function parellaAmbX1({ x1, ...entrada }) {
  const { z1, z2, m } = entrada;
  const { sumaXE } = parametresParella(entrada);
  return calcularParella({ ...entrada, relacio: gruixBase(z1, m, x1) / gruixBase(z2, m, sumaXE - x1) });
}

// cas de prova: perfil A, sense joc, 1500 rpm i 10 000 h
const CAS = { z1: 11, z2: 26, m: 2.25, a: 43, x1: 0.465 };
const DADES = {
  b: 25, sigmaFlim1: 300, sigmaFlim2: 300, tipusAcer1: 'bonificat', tipusAcer2: 'bonificat',
  corbaYN: 'limitat', SFmin: 1.4, N2: (9e8 * 11) / 26, KA: 1.25, Kv: 1, Kbeta: 1.3, Kalpha: 1,
};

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

test('flexió: valors intermedis i força admissible del cas de prova', () => {
  const [p, r] = capacitatFlexio(parellaAmbX1(CAS), DADES);
  aprop(p.YF * p.YS, 3.2346, 1e-4);
  aprop(r.YF * r.YS, 3.2914, 1e-4);
  aprop(p.N, 9e8, 1e-3);
  for (const { N, YF, YS, YN, sigmaFP, Ft } of [p, r]) {
    aprop(YN, (3e6 / N) ** 0.02, 1e-12);
    aprop(sigmaFP, (300 * 2 * YN) / 1.4, 1e-9);
    // a la força admissible, la tensió (sense Y_ε) és just σ_FP
    aprop((Ft / (25 * 2.25)) * YF * YS * 1.25 * 1.3, sigmaFP, 1e-9);
  }
  const ambKv = capacitatFlexio(parellaAmbX1(CAS), { ...DADES, Kv: 1.2 });
  aprop(ambKv[0].Ft, p.Ft / 1.2, 1e-9);
});

test('flexió: a l\'equilibri (Equi.Res.), les dues rodes admeten la mateixa força', () => {
  const casos = [
    DADES,
    { ...DADES, sigmaFlim1: 425, tipusAcer1: 'cementat', N2: 2e5 },
    { ...DADES, tipusAcer2: 'nitrurat', sigmaFlim2: 320, N2: 4e5 },
  ];
  for (const dades of casos) {
    for (const joc of [0, 0.15]) {
      const entrada = { z1: 25, z2: 40, m: 2, a: 66, joc };
      const { relacio } = equilibriFlexio(parametresParella(entrada), dades);
      const [p, r] = capacitatFlexio(calcularParella({ ...entrada, relacio }), dades);
      aprop(p.Ft / r.Ft, 1, 1e-6);
    }
  }
});

test('flexió: sense resultat si el mètode no és aplicable', () => {
  const parella = parellaAmbX1(CAS);
  assert.equal(capacitatFlexio({ ...parella, epsilonAlpha: 2 }, DADES), null);
  assert.equal(capacitatFlexio({ ...parella, epsilonAlpha: 1 }, DADES), null);
  assert.equal(capacitatFlexio({ ...parella, avisos: [{ nivell: 'error', text: '' }] }, DADES), null);
  assert.ok(capacitatFlexio({ ...parella, avisos: [{ nivell: 'avis', text: '' }] }, DADES));
});

test('secció crítica: s_F coincideix amb la tangent a 30° de la trocoide de l\'eina', () => {
  for (const perfil of Object.keys(PERFILS)) {
    for (const [z, x] of [[11, 0.465], [26, 0.215], [17, -0.328]]) { // l'últim, amb soscavament
      const m = 2;
      const cr = dadesCremallera(m, x, perfil);
      const punt = (phi) => {
        const { R, beta } = puntTrocoide(phi, (z * m) / 2, cr);
        return [R * Math.sin(beta), R * Math.cos(beta)];
      };
      // angle entre la tangent i l'eix de la dent
      const angle = (phi) => {
        const [xa, ya] = punt(phi - 1e-6);
        const [xb, yb] = punt(phi + 1e-6);
        return Math.atan(Math.abs((xb - xa) / (yb - ya)));
      };
      // de la tangent horitzontal al fons (φ₀, centre de l'eina a l'eix) cap al flanc
      const phi0 = -cr.uC / ((z * m) / 2);
      const candidats = [];
      for (const sentit of [1, -1]) {
        let a = phi0 + sentit * 1e-4;
        for (let i = 1; i <= 2000; i++) {
          const c = phi0 + sentit * (1e-4 + i * 5e-4);
          if ((angle(a) - Math.PI / 6) * (angle(c) - Math.PI / 6) <= 0) {
            let [u, v] = [a, c];
            for (let j = 0; j < 50; j++) {
              const mig = (u + v) / 2;
              if ((angle(u) - Math.PI / 6) * (angle(mig) - Math.PI / 6) <= 0) v = mig;
              else u = mig;
            }
            candidats.push((2 * punt(u)[0]) / m);
          }
          a = c;
        }
      }
      const { sF } = factorsFlexio({ z, m, x, perfil, alpha: cr.alpha, da: m * (z + 2 * (PERFILS[perfil].haP + x)) }, 1.2);
      assert.ok(candidats.some((s) => Math.abs(s - sF) < 1e-4), `${perfil}, z = ${z}: ${sF} no és a [${candidats}]`);
    }
  }
});

const DADES_H = {
  ...DADES, sigmaHlim1: 730, sigmaHlim2: 730, E1: 206000, nu1: 0.3, E2: 206000, nu2: 0.3, SHmin: 1,
};

test('factor de vida a pitting Z_N', () => {
  for (const tipus of ['bonificat', 'cementat']) {
    assert.equal(factorVidaPitting(1e5, tipus), 1.6);
    aprop(factorVidaPitting(5e6, tipus), 10 ** 0.0756, 1e-12);
    assert.equal(factorVidaPitting(5e7, tipus), 1);
  }
  assert.equal(factorVidaPitting(1e5, 'nitrurat'), 1.3);
  aprop(factorVidaPitting(2e5, 'nitrurat'), 10 ** 0.0875, 1e-12);
  assert.equal(factorVidaPitting(2e6, 'nitrurat'), 1);
  for (const tipus of TIPUS_ACER) {
    assert.equal(factorVidaPitting(1e10, tipus), 1);
    let previ = Infinity; // mai no augmenta amb els cicles
    for (let e = 4; e <= 10; e += 0.01) {
      const ZN = factorVidaPitting(10 ** e, tipus);
      assert.ok(ZN <= previ, `${tipus}, N = 10^${e}`);
      previ = ZN;
    }
  }
});

test('factor d\'elasticitat Z_E', () => {
  aprop(factorElasticitat(DADES_H), 189.8, 0.05);
  const mixt = { E1: 206000, nu1: 0.3, E2: 103000, nu2: 0.3 }; // 1/E: 1 + 2 en lloc de 1 + 1
  aprop(factorElasticitat(mixt) / factorElasticitat(DADES_H), Math.sqrt(2 / 3), 1e-12);
});

test('pitting: valors intermedis i força admissible del cas de prova', () => {
  const parella = parellaAmbX1(CAS);
  const { u, ZE, ZH, Zepsilon, rodes } = capacitatPitting(parella, DADES_H);
  aprop(u, 26 / 11, 1e-12);
  aprop(ZH, 2.22709, 1e-5);
  aprop(Zepsilon, 0.95327, 1e-5);
  aprop(rodes[0].ZBD, 1.13575, 1e-5);
  assert.equal(rodes[1].ZBD, 1); // M₂ = 0,915
  for (const { ZBD, ZN, sigmaHP, Ft } of rodes) {
    assert.equal(ZN, 1);
    assert.equal(sigmaHP, 730);
    // a la força admissible, la pressió de contacte és just σ_HP
    const sigmaH0 = ZH * ZE * Zepsilon * Math.sqrt((Ft / (24.75 * 25)) * ((u + 1) / u));
    aprop(ZBD * sigmaH0 * Math.sqrt(1.25 * 1.3), sigmaHP, 1e-9);
  }
  const ambKv = capacitatPitting(parella, { ...DADES_H, Kv: 1.2 });
  aprop(ambKv.rodes[0].Ft, rodes[0].Ft / 1.2, 1e-9);
  assert.equal(capacitatPitting({ ...parella, epsilonAlpha: 2 }, DADES_H), null);
});

test('pitting: Z_B i Z_D coincideixen amb els radis de curvatura', () => {
  const casos = [
    CAS,
    { z1: 17, z2: 40, m: 2, a: 58, x1: 0.3, joc: 0.15 },
    { z1: 20, z2: 20, m: 2, a: 40.5, x1: 0.25, perfil: 'D' },
    { z1: 26, z2: 11, m: 2.25, a: 43, x1: 0.215 }, // el pinyó és la roda gran: mana Z_D
  ];
  const obtinguts = [];
  for (const cas of casos) {
    const parella = parellaAmbX1(cas);
    const { gA, gE, T1T2, alphaW } = parella;
    const pb = Math.PI * cas.m * Math.cos(parella.entrada.alpha);
    const rho1C = (parella.rodes[0].dw / 2) * Math.sin(alphaW);
    // la pressió és proporcional a √(1/ρ₁ + 1/ρ₂), i ρ₁ + ρ₂ = T₁T₂
    const Z = (rho1) => Math.max(1, Math.sqrt((rho1C * (T1T2 - rho1C)) / (rho1 * (T1T2 - rho1))));
    const { rodes } = capacitatPitting(parella, DADES_H);
    aprop(rodes[0].ZBD, Z(gE - pb), 1e-9, 'Z_B');
    aprop(rodes[1].ZBD, Z(gA + pb), 1e-9, 'Z_D');
    obtinguts.push(rodes.map(({ ZBD }) => ZBD));
  }
  aprop(obtinguts[3][1], obtinguts[0][0], 1e-3, 'parella intercanviada');
});

test('pitting: pot limitar la roda amb la σ_HP més alta', () => {
  // la roda té menys σ_HP, però Z_B fa que limiti el pinyó
  const { rodes: [p, r] } = capacitatPitting(parellaAmbX1(CAS), { ...DADES_H, sigmaHlim2: 700 });
  assert.ok(p.sigmaHP > r.sigmaHP);
  assert.ok(p.Ft < r.Ft);
});

test('n₁ i hores per defecte no canvien el repartiment inicial (abans, N₂ = 10⁸)', () => {
  const { valors, flexio, capacitat } = configPerDefecte();
  const p = parametresParella(valors);
  const [, N2] = ciclesVida({ ...valors, ...capacitat });
  const x1 = (N) => equilibriFlexio(p, { ...flexio, N2: N }).x1;
  assert.ok(Math.abs(x1(N2) - x1(1e8)) < 1e-9);
});
