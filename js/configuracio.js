// Configuració de l'aplicació: valors per defecte, tema i colors.
// Funcions pures (sense DOM) per poder-les provar; la interfície és a ui.js.

import { PERFILS } from './geometry.js';
import { MATERIALS, TIPUS_ACER } from './capacitat.js';

export const CLAU_CONFIG = 'gearcalc.config';

/** Colors de dibuix de cada tema. Els farciments porten opacitat (#rrggbbaa). */
export const COLORS_TEMA = Object.freeze({
  clar: Object.freeze({
    pinyo: '#2f6fd0',
    pinyoFarciment: '#2f6fd029',
    roda: '#c2571a',
    rodaFarciment: '#c2571a29',
    eixos: '#8a919c',
    eina: '#52677d',
    einaFarciment: '#52677d29',
  }),
  fosc: Object.freeze({
    pinyo: '#6ea2ff',
    pinyoFarciment: '#6ea2ff2e',
    roda: '#ff9a5c',
    rodaFarciment: '#ff9a5c29',
    eixos: '#6e7580',
    eina: '#a7b8ca',
    einaFarciment: '#a7b8ca29',
  }),
});

/** Propietat CSS de cada color de dibuix. */
export const VARIABLE_CSS = Object.freeze({
  pinyo: '--pinyo',
  pinyoFarciment: '--pinyo-farciment',
  roda: '--roda',
  rodaFarciment: '--roda-farciment',
  eixos: '--auxiliar',
  eina: '--eina',
  einaFarciment: '--eina-farciment',
});

export const TEMES = Object.freeze(['sistema', 'clar', 'fosc']);
export const PERFILS_VALIDS = Object.freeze(Object.keys(PERFILS));

/** Corbes del factor de vida Y_N (vegeu factorVida a flexio.js). */
export const CORBES_YN = Object.freeze(['limitat', 'durabilitat', 'cap']);

export const CONFIG_PER_DEFECTE = Object.freeze({
  valors: Object.freeze({ z1: 17, z2: 40, m: 2, a: 58, perfil: 'A', joc: 0.15 }),
  // σ_Flim (MPa; s'entra al bloc Capacitat de càrrega), corba Y_N i s_a mínim (× m; limita Equi.Res.)
  flexio: Object.freeze({ sigmaFlim1: 425, sigmaFlim2: 425, corbaYN: 'limitat', saMin: 0.3 }),
  // capacitat de càrrega. b1, b2, σ_Hlim i T1 poden ser null (sense entrar; sense b2, b2 = b1).
  // T1 (N·m) és el parell que es comprova (càlcul invers).
  // us: % de les hores en què treballa aquesta marxa (la parella)
  // n1, hores i material (cementat, SCM415H), per a un canvi de marxes de motocicleta: motor a 6000 rpm amb reducció primària
  // de 3, i vida de 100 000 km a 100 km/h de mitjana
  // material: clau de MATERIALS o 'manual'. Kbeta = K_Hβ = K_Fβ; Kalpha = K_Hα = K_Fα
  capacitat: Object.freeze({
    b1: null, b2: null, n1: 2000, hores: 1000, us: 100,
    material1: 'cementat', tipusAcer1: 'cementat', sigmaHlim1: 1500, E1: 206000, nu1: 0.3,
    material2: 'cementat', tipusAcer2: 'cementat', sigmaHlim2: 1500, E2: 206000, nu2: 0.3,
    KA: 1.25, Kbeta: 1.3, Kalpha: 1, SHmin: 1, SFmin: 1.4, Qv: 8, T1: null,
  }),
  tema: 'sistema',
  colors: Object.freeze({ clar: Object.freeze({}), fosc: Object.freeze({}) }), // només els canvis
});

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

/** Còpia nova i neta de la configuració per defecte. */
export function configPerDefecte() {
  return {
    valors: { ...CONFIG_PER_DEFECTE.valors },
    flexio: { ...CONFIG_PER_DEFECTE.flexio },
    capacitat: { ...CONFIG_PER_DEFECTE.capacitat },
    tema: CONFIG_PER_DEFECTE.tema,
    colors: { clar: {}, fosc: {} },
  };
}

/** Indica si v és un valor correcte del paràmetre k de flexio. */
export function flexioValid(k, v) {
  if (k === 'corbaYN') return CORBES_YN.includes(v);
  return Number.isFinite(v) && (k === 'saMin' ? v >= 0 : v > 0);
}

/** Paràmetres de capacitat que es poden deixar buits (null). */
export const CAPACITAT_OPCIONAL = Object.freeze(['b1', 'b2', 'sigmaHlim1', 'sigmaHlim2', 'T1']);

/** Indica si v és un valor correcte del paràmetre k de capacitat. */
export function capacitatValid(k, v) {
  if (v === null) return CAPACITAT_OPCIONAL.includes(k);
  if (/^material[12]$/.test(k)) return v === 'manual' || Object.keys(MATERIALS).includes(v);
  if (/^tipusAcer[12]$/.test(k)) return TIPUS_ACER.includes(v);
  if (!Number.isFinite(v)) return false;
  if (k === 'us') return v > 0 && v <= 100;
  if (/^nu[12]$/.test(k)) return v >= 0 && v < 0.5;
  if (k === 'Qv') return Number.isInteger(v) && v >= 5 && v <= 11; // corbes de K_v de l'AGMA
  if (['KA', 'Kbeta', 'Kalpha'].includes(k)) return v >= 1;
  return v > 0;
}

/**
 * Posa a la configuració el material d'una roda (i = 1 pinyó, 2 roda) i els seus valors.
 * Amb 'manual' es conserven els valors que hi hagi.
 */
export function aplicarMaterial(config, i, material) {
  config.capacitat[`material${i}`] = material;
  if (material === 'manual') return;
  const { sigmaFlim, ...valors } = MATERIALS[material];
  config.flexio[`sigmaFlim${i}`] = sigmaFlim;
  for (const [k, v] of Object.entries(valors)) config.capacitat[`${k}${i}`] = v;
}

/**
 * Valida una configuració llegida (p. ex. de localStorage) i la completa amb els valors
 * per defecte. Els camps incorrectes es descarten.
 */
export function normalitzarConfig(brut) {
  const c = configPerDefecte();
  if (!brut || typeof brut !== 'object') return c;
  const v = brut.valors || {};
  const enter = (n) => Number.isInteger(n) && n >= 5;
  if (enter(v.z1)) c.valors.z1 = v.z1;
  if (enter(v.z2)) c.valors.z2 = v.z2;
  if (Number.isFinite(v.m) && v.m > 0) c.valors.m = v.m;
  if (Number.isFinite(v.a) && v.a > 0) c.valors.a = v.a;
  if (PERFILS_VALIDS.includes(v.perfil)) c.valors.perfil = v.perfil;
  if (Number.isFinite(v.joc) && v.joc >= 0) c.valors.joc = v.joc;
  const f = brut.flexio || {};
  for (const k of Object.keys(c.flexio)) if (flexioValid(k, f[k])) c.flexio[k] = f[k];
  const cap = brut.capacitat || {};
  for (const k of Object.keys(c.capacitat)) if (capacitatValid(k, cap[k])) c.capacitat[k] = cap[k];
  for (const i of [1, 2]) {
    let material = c.capacitat[`material${i}`];
    const sigmaFlim = c.flexio[`sigmaFlim${i}`];
    // abans de la capacitat de càrrega, el σ_Flim per defecte era el del bonificat
    if (!brut.capacitat && sigmaFlim === MATERIALS.bonificat.sigmaFlim) material = 'bonificat';
    if (!brut.capacitat && sigmaFlim !== MATERIALS[material].sigmaFlim) {
      // configuració anterior a la capacitat de càrrega, amb un σ_Flim propi: es conserva, amb
      // la corba Y_N que s'aplicava (cementat). El σ_Hlim no se sap i s'ha d'entrar
      Object.assign(c.capacitat, {
        [`material${i}`]: 'manual', [`tipusAcer${i}`]: 'cementat', [`sigmaHlim${i}`]: null,
      });
    } else {
      aplicarMaterial(c, i, material); // els valors d'un material típic surten de MATERIALS
    }
  }
  if (TEMES.includes(brut.tema)) c.tema = brut.tema;
  for (const t of ['clar', 'fosc']) {
    const col = (brut.colors && brut.colors[t]) || {};
    for (const k of Object.keys(COLORS_TEMA[t])) {
      if (typeof col[k] === 'string' && HEX.test(col[k])) c.colors[t][k] = col[k].toLowerCase();
    }
  }
  return c;
}

/** Tema efectiu ('clar' | 'fosc') segons la configuració i la preferència del sistema. */
export const temaEfectiu = (tema, sistemaFosc) => (tema === 'sistema' ? (sistemaFosc ? 'fosc' : 'clar') : tema);

/** Colors de dibuix d'un tema amb els canvis de l'usuari aplicats. */
export function colorsTema(config, tema) {
  return { ...COLORS_TEMA[tema], ...config.colors[tema] };
}

/** Separa '#rrggbbaa' en color '#rrggbb' i opacitat 0–1. */
export function separarHex(hex) {
  const h = hex.toLowerCase();
  return { color: h.slice(0, 7), opacitat: h.length === 9 ? parseInt(h.slice(7), 16) / 255 : 1 };
}

/** Uneix color '#rrggbb' i opacitat 0–1 en '#rrggbbaa' (o '#rrggbb' si és opac). */
export function unirHex(color, opacitat = 1) {
  const o = Math.round(Math.min(1, Math.max(0, opacitat)) * 255);
  return o === 255 ? color.toLowerCase() : color.toLowerCase() + o.toString(16).padStart(2, '0');
}

/** Color de la peça en brut a la vista de generació: el farciment amb el doble d'opacitat. */
export function colorBrut(farciment) {
  const { color, opacitat } = separarHex(farciment);
  return unirHex(color, Math.min(1, Math.max(0.2, 2 * opacitat)));
}
