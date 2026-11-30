// Capacitat de càrrega de la parella (ISO 6336, mètode simplificat, dentat recte).
// Funcions pures: sense accés al DOM. Longituds en mm, forces en N, tensions en MPa, velocitats en rpm.
import { factorsFlexio, factorVida, tensionsAdmissibles } from './flexio.js';

/** Factor de correcció de tensions Y_ST: σ_Flim és la tensió nominal de les provetes de la ISO 6336. */
export const Y_ST = 2;

/** Tipus d'acer: determinen les corbes de vida Y_N i Z_N. */
export const TIPUS_ACER = Object.freeze(['bonificat', 'nitrurat', 'cementat']);

/**
 * Materials típics. Les tensions límit són orientatives, de la qualitat MQ de la ISO 6336-5:
 * bonificat, σ_Hlim = 1,313 HV + 373 i σ_Flim = 0,425 HV + 187 amb 270 HV (arrodonides);
 * nitrurat, acer de nitruració nitrurat en gas; cementat, el valor MQ més baix de σ_Flim.
 * E i ν són el mòdul elàstic i el coeficient de Poisson (per a Z_E).
 */
export const MATERIALS = Object.freeze({
  bonificat: Object.freeze({ tipusAcer: 'bonificat', sigmaHlim: 730, sigmaFlim: 300, E: 206000, nu: 0.3 }),
  nitrurat: Object.freeze({ tipusAcer: 'nitrurat', sigmaHlim: 1250, sigmaFlim: 420, E: 206000, nu: 0.3 }),
  cementat: Object.freeze({ tipusAcer: 'cementat', sigmaHlim: 1500, sigmaFlim: 425, E: 206000, nu: 0.3 }),
});

/** Cicles de càrrega [N₁, N₂] en la vida demanada: N₁ = 60 n₁ h i N₂ = N₁ z₁ / z₂. */
export function ciclesVida({ z1, z2, n1, hores }) {
  const N1 = 60 * n1 * hores;
  return [N1, (N1 * z1) / z2];
}

/** Amplada efectiva b = min(b₁, b₂); sense b₂, b = b₁. Retorna null si falta b₁. */
export function ampladaEfectiva(b1, b2) {
  if (b1 === null) return null;
  return b2 === null ? b1 : Math.min(b1, b2);
}

/**
 * Indica si el mètode és aplicable a una parella (resultat de calcularParella): sense errors
 * (interferència, dent punxeguda o destruïda pel soscavament…) i amb 1 < ε_α < 2.
 */
export function metodeAplicable(parella) {
  return parella.epsilonAlpha > 1 && parella.epsilonAlpha < 2
    && !parella.avisos.some(({ nivell }) => nivell === 'error');
}

/**
 * Resistència a flexió de cada roda (ISO 6336-3, mètode B).
 * Sense Y_ε: Y_F i Y_S ja són per a la càrrega al punt exterior d'engranament simple
 * (Y_ε és del mètode C, amb la càrrega al cap). Y_δrelT = Y_RrelT = Y_X = 1.
 * parella: resultat de calcularParella. dades:
 *   b (amplada efectiva), sigmaFlim1, sigmaFlim2, tipusAcer1, tipusAcer2, corbaYN, SFmin,
 *   N2 (cicles de la roda), KA, Kv, Kbeta (K_Fβ) i Kalpha (K_Fα)
 * Retorna, per a [pinyó, roda], { N, YF, YS, YN, sigmaFP, Ft }, on Ft és la força tangencial
 * admissible sobre el diàmetre de referència, o null si el mètode no és aplicable.
 */
export function capacitatFlexio(parella, dades) {
  if (!metodeAplicable(parella)) return null;
  const { z1, z2, m } = parella.entrada;
  const { b, N2, corbaYN, SFmin, KA, Kv, Kbeta, Kalpha } = dades;
  const factors = parella.rodes.map((roda) => factorsFlexio(roda, parella.epsilonAlpha));
  if (factors.includes(null)) return null;
  const cicles = [(N2 * z2) / z1, N2];
  const tipus = [dades.tipusAcer1, dades.tipusAcer2];
  return tensionsAdmissibles(z1, z2, dades).map((sigmaFlimYN, i) => {
    const { YF, YS } = factors[i];
    const sigmaFP = (sigmaFlimYN * Y_ST) / SFmin;
    return {
      N: cicles[i],
      YF,
      YS,
      YN: factorVida(cicles[i], corbaYN, tipus[i]),
      sigmaFP,
      Ft: (sigmaFP * b * m) / (YF * YS * KA * Kv * Kbeta * Kalpha),
    };
  });
}

/** Z_N de cada tipus d'acer: ZNmax fins a 10⁵ cicles, (Nlim / N)^exponent fins a Nlim i 1 per sobre. */
const VIDA_PITTING = Object.freeze({
  bonificat: Object.freeze({ ZNmax: 1.6, Nlim: 5e7, exponent: 0.0756 }),
  nitrurat: Object.freeze({ ZNmax: 1.3, Nlim: 2e6, exponent: 0.0875 }), // acer de nitruració, en gas
  cementat: Object.freeze({ ZNmax: 1.6, Nlim: 5e7, exponent: 0.0756 }),
});

/**
 * Factor de vida a pressió superficial Z_N de l'acer per a N cicles. Z_N = 1 a vida llarga només
 * val amb lubricació, material i fabricació òptims; si no, baixa fins a 0,85 a 10¹⁰ cicles.
 */
export function factorVidaPitting(N, tipusAcer) {
  const { ZNmax, Nlim, exponent } = VIDA_PITTING[tipusAcer];
  if (N <= 1e5) return ZNmax;
  return N <= Nlim ? Math.min(ZNmax, (Nlim / N) ** exponent) : 1;
}

/** Factor d'elasticitat Z_E (√MPa): 189,8 per a acer/acer (E = 206 000 MPa i ν = 0,3). */
export function factorElasticitat({ E1, nu1, E2, nu2 }) {
  return 1 / Math.sqrt(Math.PI * ((1 - nu1 ** 2) / E1 + (1 - nu2 ** 2) / E2));
}

/**
 * Resistència a pressió superficial (pitting) de cada roda (ISO 6336-2, dentat recte).
 * Z_H dona la pressió al punt primitiu; Z_B (pinyó) i Z_D (roda) la passen al punt interior
 * d'engranament simple si allà és més alta. Z_L = Z_v = Z_R = Z_W = Z_X = 1.
 * parella: resultat de calcularParella. dades:
 *   b (amplada efectiva), sigmaHlim1, sigmaHlim2, tipusAcer1, tipusAcer2, E1, nu1, E2, nu2,
 *   SHmin, N2 (cicles de la roda), KA, Kv, Kbeta (K_Hβ) i Kalpha (K_Hα)
 * Retorna { u, ZE, ZH, Zepsilon, rodes: [pinyó, roda] } o null si el mètode no és aplicable.
 * De cada roda: { N, ZBD (Z_B o Z_D), ZN, sigmaHP, Ft }, on Ft és la força tangencial admissible
 * sobre el diàmetre de referència. La limitació de la parella és la Ft més petita.
 */
export function capacitatPitting(parella, dades) {
  if (!metodeAplicable(parella)) return null;
  const { z1, z2, alpha } = parella.entrada;
  const { rodes, alphaW, epsilonAlpha } = parella;
  const { b, N2, SHmin, KA, Kv, Kbeta, Kalpha } = dades;
  const u = z2 / z1;
  const ZE = factorElasticitat(dades);
  const ZH = Math.sqrt((2 * Math.cos(alphaW)) / (Math.cos(alpha) ** 2 * Math.sin(alphaW)));
  const Zepsilon = Math.sqrt((4 - epsilonAlpha) / 3);

  const pas = rodes.map(({ z }) => (2 * Math.PI) / z);
  const tanCap = rodes.map(({ da, db }) => Math.sqrt((da / db) ** 2 - 1));
  // M₁ (i = 0) o M₂ (i = 1); j és l'altra roda
  const M = (i, j) => Math.tan(alphaW)
    / Math.sqrt((tanCap[i] - pas[i]) * (tanCap[j] - (epsilonAlpha - 1) * pas[j]));

  const resultat = (N, ZBD, sigmaHlim, tipusAcer) => {
    const ZN = factorVidaPitting(N, tipusAcer);
    const sigmaHP = (sigmaHlim * ZN) / SHmin;
    const Ft = ((sigmaHP / (ZH * ZE * Zepsilon * ZBD)) ** 2 * rodes[0].d * b * u)
      / ((u + 1) * KA * Kv * Kbeta * Kalpha);
    return { N, ZBD, ZN, sigmaHP, Ft };
  };
  return {
    u,
    ZE,
    ZH,
    Zepsilon,
    rodes: [
      resultat((N2 * z2) / z1, Math.max(1, M(0, 1)), dades.sigmaHlim1, dades.tipusAcer1),
      resultat(N2, Math.max(1, M(1, 0)), dades.sigmaHlim2, dades.tipusAcer2),
    ],
  };
}
