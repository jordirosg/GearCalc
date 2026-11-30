// Equilibri de resistència a flexió entre pinyó i roda (ISO 6336-3, mètode B, dentat recte).
// Troba el repartiment de desplaçaments que iguala els coeficients de seguretat S_F1 = S_F2.
// Funcions pures: sense accés al DOM. Longituds en mm, angles en radiants, tensions en MPa.
//
// No inclou Y_ST, Y_δrelT, Y_RrelT ni Y_X: amb el mateix mòdul i acabat són pràcticament iguals
// a les dues rodes. Tampoc comprova la pressió superficial.
import {
  PERFILS, inv, gruixBase, gruixReferencia, repartirDesplacaments, desplacamentMinim,
} from './geometry.js';

/** Y_N de cada tipus d'acer fins a 3·10⁶ cicles: YNmax fins a Nmax i, després, (3·10⁶ / N)^exponent. */
const VIDA_FLEXIO = Object.freeze({
  bonificat: Object.freeze({ YNmax: 2.5, Nmax: 1e4, exponent: 0.16 }),
  nitrurat: Object.freeze({ YNmax: 1.6, Nmax: 1e3, exponent: 0.059 }), // acer de nitruració, en gas
  cementat: Object.freeze({ YNmax: 2.5, Nmax: 1e3, exponent: 0.115 }),
});

/**
 * Factor de vida Y_N de l'acer per a N cicles.
 * corba: 'limitat' (vida llarga amb dany limitat), 'durabilitat' (Y_N = 1 per sobre de
 * 3·10⁶ cicles) o 'cap' (no considera la fatiga: Y_N = 1 sempre).
 * tipusAcer: 'bonificat', 'nitrurat' o 'cementat'; només influeix fins a 3·10⁶ cicles.
 */
export function factorVida(N, corba, tipusAcer = 'cementat') {
  if (corba === 'cap') return 1;
  const { YNmax, Nmax, exponent } = VIDA_FLEXIO[tipusAcer];
  if (N <= Nmax) return YNmax;
  if (N <= 3e6) return Math.min(YNmax, (3e6 / N) ** exponent);
  return corba === 'durabilitat' ? 1 : (3e6 / N) ** 0.02;
}

/**
 * Tensions admissibles σ_FP = σ_Flim · Y_N de pinyó i roda.
 * @param {{sigmaFlim1:number,sigmaFlim2:number,tipusAcer1?:string,tipusAcer2?:string,N2:number,corbaYN:string}} material
 *   N2 = cicles de la roda; el pinyó en fa N₁ = N₂ z₂ / z₁
 */
export function tensionsAdmissibles(z1, z2, {
  sigmaFlim1, sigmaFlim2, tipusAcer1, tipusAcer2, N2, corbaYN,
}) {
  return [
    sigmaFlim1 * factorVida((N2 * z2) / z1, corbaYN, tipusAcer1),
    sigmaFlim2 * factorVida(N2, corbaYN, tipusAcer2),
  ];
}

/**
 * Factors de forma Y_F i de concentració de tensions Y_S d'una roda.
 * Secció crítica a la tangent de 30° sobre la trocoide del peu; càrrega al punt exterior
 * d'engranament simple. x és el desplaçament de generació i da el diàmetre de cap.
 * Retorna també, en múltiples de m: sF (gruix de la secció crítica), hFe (braç) i rhoF
 * (radi d'acord). Retorna null si la geometria no és vàlida.
 */
export function factorsFlexio({ z, m, x, da, perfil, alpha }, epsilonAlpha) {
  const { hfP, rhoFP } = PERFILS[perfil];
  const rb = (z * m * Math.cos(alpha)) / 2;
  const E = Math.PI / 4 - hfP * Math.tan(alpha) - ((1 - Math.sin(alpha)) * rhoFP) / Math.cos(alpha); // E / m
  const G = rhoFP - hfP + x;
  const H = (2 / z) * (Math.PI / 2 - E) - Math.PI / 3;
  let theta = Math.PI / 6;
  for (let i = 0; i < 300; i++) theta = ((2 * G) / z) * Math.tan(theta) - H;
  const cosT = Math.cos(theta);

  const sF = z * Math.sin(Math.PI / 3 - theta) + Math.sqrt(3) * (G / cosT - rhoFP);
  const rhoF = rhoFP + (2 * G * G) / (cosT * (z * cosT * cosT - 2 * G));

  // punt exterior d'engranament simple: (ε_α − 1) passos base abans del cap
  const pb = Math.PI * m * Math.cos(alpha);
  const re = Math.hypot(Math.sqrt((da / 2) ** 2 - rb * rb) - pb * (epsilonAlpha - 1), rb);
  const alphaE = Math.acos(rb / re);
  const gammaE = (Math.PI / 2 + 2 * x * Math.tan(alpha)) / z + inv(alpha) - inv(alphaE);
  const alphaFe = alphaE - gammaE;
  const hFe = 0.5 * (((Math.cos(gammaE) - Math.sin(gammaE) * Math.tan(alphaFe)) * 2 * re) / m
    - z * Math.cos(Math.PI / 3 - theta) - G / cosT + rhoFP);

  const YF = (6 * hFe * Math.cos(alphaFe)) / (sF * sF * Math.cos(alpha));
  const L = sF / hFe;
  const qs = sF / (2 * rhoF);
  const YS = (1.2 + 0.13 * L) * qs ** (1 / (1.21 + 2.3 / L));
  const valid = [YF, YS, sF, hFe, rhoF].every(Number.isFinite) && YF > 0 && YS > 0 && sF > 0;
  return valid ? { YF, YS, sF, hFe, rhoF } : null;
}

/**
 * Flexió de la parella amb un altre repartiment: x1 és el desplaçament de generació del pinyó
 * (amb el joc) i el de la roda és x₂ = Σx − x₁. Com a calcularParella, els diàmetres de cap
 * surten dels desplaçaments de joc nul amb la mateixa relació s_b1 / s_b2.
 * parella: resultat de parametresParella o de calcularParella; sigmaFP: [σ_FP1, σ_FP2].
 * Retorna { x1, x2, relacio, epsilonAlpha, factors: [pinyó, roda], sa, carrega, relacioSF }:
 *   sa = gruixos al cap, en múltiples de m
 *   carrega = [Y_F1 Y_S1 σ_FP2 / σ_FP1, Y_F2 Y_S2], comparables entre si: σ_F / σ_FP de cada
 *     roda és la seva càrrega per un mateix factor F_t / (b m σ_FP2)
 *   relacioSF = S_F1 / S_F2 = carrega[1] / carrega[0]
 * o null si amb aquest repartiment no hi ha engranament vàlid.
 */
export function flexioParella(parella, x1, sigmaFP) {
  const { z1, z2, m, a, perfil, alpha } = parella.entrada;
  const { sumaX, sumaXE, k, alphaW } = parella;
  const x2 = sumaXE - x1;
  const sb1 = gruixBase(z1, m, x1, alpha);
  const sb2 = gruixBase(z2, m, x2, alpha);
  if (!(sb1 > 0 && sb2 > 0)) return null;
  const relacio = sb1 / sb2;

  const nominals = repartirDesplacaments(z1, z2, sumaX, relacio, alpha);
  const rodes = [[z1, x1], [z2, x2]].map(([z, x], i) => ({
    z, m, x, perfil, alpha, da: m * (z + 2 * (PERFILS[perfil].haP + nominals[i] + k)),
  }));
  // longitud de generació de l'evolvent al cap
  const generacioCap = ({ z, da }) => Math.sqrt((da / 2) ** 2 - ((z * m * Math.cos(alpha)) / 2) ** 2);
  const epsilonAlpha = (generacioCap(rodes[0]) + generacioCap(rodes[1]) - a * Math.sin(alphaW))
    / (Math.PI * m * Math.cos(alpha));
  if (!(epsilonAlpha > 1)) return null;

  const factors = rodes.map((roda) => factorsFlexio(roda, epsilonAlpha));
  const [p, r] = factors;
  if (!p || !r) return null;
  // σ_F = F_t Y_F Y_S / (b m), amb la mateixa F_t i la mateixa b a les dues rodes
  const carrega = [(p.YF * p.YS * sigmaFP[1]) / sigmaFP[0], r.YF * r.YS];
  const sa = rodes.map(({ z, x, da }) => {
    const alphaA = Math.acos((z * m * Math.cos(alpha)) / da);
    return (da * (gruixReferencia(m, x, alpha) / (z * m) + inv(alpha) - inv(alphaA))) / m;
  });
  return {
    x1, x2, relacio, epsilonAlpha, factors, sa, carrega, relacioSF: carrega[1] / carrega[0],
  };
}

/**
 * Repartiment d'igual resistència a flexió (S_F1 = S_F2): escombra x₁ al voltant de Σx / 2
 * i afina el canvi de signe per bisecció. N'hi ha prou amb el resultat de parametresParella:
 * no depèn del repartiment actual ni cal haver tallat les dents.
 * Retorna el resultat de flexioParella a l'equilibri, o null si no n'hi ha.
 */
export function equilibriFlexio(parella, material) {
  const { z1, z2 } = parella.entrada;
  const sigmaFP = tensionsAdmissibles(z1, z2, material);
  const centre = parella.sumaXE / 2;
  const marge = 1.2; // x₁ = Σx / 2 ± marge
  const n = 240;
  const avaluar = (x1) => flexioParella(parella, x1, sigmaFP);

  let previ = null;
  for (let i = 0; i <= n; i++) {
    const actual = avaluar(centre + marge * ((2 * i) / n - 1));
    if (actual && previ && (actual.relacioSF >= 1) !== (previ.relacioSF >= 1)) {
      let A = previ;
      let B = actual;
      for (let j = 0; j < 50; j++) {
        const mig = avaluar((A.x1 + B.x1) / 2);
        if (!mig) break;
        if ((mig.relacioSF >= 1) === (A.relacioSF >= 1)) A = mig;
        else B = mig;
      }
      if (Math.abs(B.relacioSF - 1) < 1e-6) return B; // si no, és una discontinuïtat
    }
    previ = actual;
  }
  return null;
}

/** Límits de x₁ sense soscavament al pinyó (mínim) ni a la roda (màxim). */
function limitsSoscavament({ entrada: { z1, z2, perfil, alpha }, sumaXE }) {
  return [desplacamentMinim(z1, perfil, alpha), sumaXE - desplacamentMinim(z2, perfil, alpha)];
}

/**
 * Zona admissible: [x₁ mínim, x₁ màxim] amb engranament vàlid, sense soscavament i amb
 * s_a ≥ saMin (en múltiples de m) a les dues rodes, o null si cap repartiment ho compleix.
 * N'hi ha prou amb el resultat de parametresParella.
 */
export function zonaAdmissible(parella, saMin) {
  const suma = parella.sumaXE;
  const [xMin1, xMax1] = limitsSoscavament(parella);
  // inclou el rang on equilibriFlexio busca i el del gràfic
  const inici = Math.max(xMin1, Math.min(-0.2, suma / 2 - 1.3));
  const final = Math.min(xMax1, Math.max(suma + 0.2, suma / 2 + 1.3));
  if (!(inici < final)) return null;
  const compleix = (x1) => {
    const p = flexioParella(parella, x1, [1, 1]);
    return p !== null && p.sa[0] >= saMin && p.sa[1] >= saMin;
  };
  const n = 240;
  const xs = Array.from({ length: n + 1 }, (_, i) => (i === n ? final : inici + ((final - inici) * i) / n));
  const bons = xs.map(compleix);
  const i0 = bons.indexOf(true);
  if (i0 < 0) return null;
  const i1 = bons.lastIndexOf(true);
  // límit entre un punt bo i el seu veí dolent, per bisecció (es queda al costat bo)
  const afinar = (bo, dolent) => {
    if (dolent === undefined) return bo;
    for (let j = 0; j < 40; j++) {
      const mig = (bo + dolent) / 2;
      if (compleix(mig)) bo = mig;
      else dolent = mig;
    }
    return bo;
  };
  return [afinar(xs[i0], xs[i0 - 1]), afinar(xs[i1], xs[i1 + 1])];
}

/**
 * Repartiment que proposa Equi.Res.: el d'igual resistència a flexió o, si és fora de la zona
 * admissible, el límit més proper. Si no hi ha zona admissible, l'equilibri no es limita.
 * N'hi ha prou amb el resultat de parametresParella. Retorna null si no hi ha equilibri, o bé:
 *   punt: resultat de flexioParella al repartiment proposat
 *   equilibri: resultat d'equilibriFlexio
 *   zona: resultat de zonaAdmissible
 *   motius: què impedeix passar del límit (buit si l'equilibri no s'ha limitat)
 */
export function repartimentFlexio(parella, material, saMin) {
  const equilibri = equilibriFlexio(parella, material);
  if (!equilibri) return null;
  const zona = zonaAdmissible(parella, saMin);
  if (!zona || (equilibri.x1 >= zona[0] && equilibri.x1 <= zona[1])) {
    return { punt: equilibri, equilibri, zona, motius: [] };
  }
  // una mica endins, perquè l'arrodoniment no torni a deixar la parella fora del límit
  const marge = Math.min(1e-6, (zona[1] - zona[0]) / 2);
  const inferior = equilibri.x1 < zona[0];
  const x1 = inferior ? zona[0] + marge : zona[1] - marge;
  const { z1, z2 } = parella.entrada;
  const sigmaFP = tensionsAdmissibles(z1, z2, material);

  const xFora = inferior ? zona[0] - 1e-4 : zona[1] + 1e-4;
  const fora = flexioParella(parella, xFora, sigmaFP);
  const [xMin1, xMax1] = limitsSoscavament(parella);
  const motius = [
    [xFora < xMin1, 'soscavament del pinyó'],
    [xFora > xMax1, 'soscavament de la roda'],
    [fora && fora.sa[0] < saMin, 'cap prim del pinyó'],
    [fora && fora.sa[1] < saMin, 'cap prim de la roda'],
    [!fora, 'engranament no vàlid'],
  ].filter(([passa]) => passa).map(([, text]) => text);
  return { punt: flexioParella(parella, x1, sigmaFP), equilibri, zona, motius };
}

/**
 * Dades del gràfic d'equilibri de flexió: la càrrega de cada roda en funció de x₁.
 * Retorna:
 *   xMin, xMax: rang de x₁ del gràfic (no depèn del repartiment actual)
 *   punts: resultats de flexioParella als repartiments amb engranament vàlid
 *   admissible: resultat de zonaAdmissible
 *   equilibri: resultat d'equilibriFlexio (o null)
 *   actual: flexioParella amb el repartiment actual (o null)
 */
export function corbesFlexio(parella, material, saMin, n = 160) {
  const { z1, z2 } = parella.entrada;
  const suma = parella.sumaXE;
  const sigmaFP = tensionsAdmissibles(z1, z2, material);
  const equilibri = equilibriFlexio(parella, material);
  const xE = equilibri ? equilibri.x1 : suma / 2;
  const xMin = Math.min(-0.2, suma / 2 - 0.8, xE - 0.1);
  const xMax = Math.max(suma + 0.2, suma / 2 + 0.8, xE + 0.1);

  const punts = [];
  for (let i = 0; i <= n; i++) {
    const p = flexioParella(parella, xMin + ((xMax - xMin) * i) / n, sigmaFP);
    if (p) punts.push(p);
  }

  return {
    xMin,
    xMax,
    punts,
    admissible: zonaAdmissible(parella, saMin),
    equilibri,
    actual: flexioParella(parella, parella.rodes[0].x, sigmaFP),
  };
}
