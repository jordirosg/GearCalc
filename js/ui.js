// Interfície: calaix d'entrada, llenç a pantalla completa (pinyó a dalt, roda a baix).
import {
  calcularParella, parametresParella, nomPerfil, cotaFabricacio, contornRoda, anglesParella, lliscamentEspecific, radAGraus, relacioDesplacamentsIguals, liniaAccio, contactesActius,
} from './geometry.js';
import {
  crearGraficLliscament, actualitzarGraficLliscament, crearGraficFlexio, actualitzarGraficFlexio, actualitzarColorsGrafic,
} from './charts.js';
import {
  CLAU_CONFIG, VARIABLE_CSS, normalitzarConfig, configPerDefecte, temaEfectiu, colorsTema, separarHex, unirHex, colorBrut, flexioValid,
  CAPACITAT_OPCIONAL, capacitatValid, aplicarMaterial,
} from './configuracio.js';
import { repartimentFlexio, corbesFlexio } from './flexio.js';
import {
  ciclesVida, ampladaEfectiva, potencia, capacitatParella, coeficientsSeguretat, avisosCapacitat,
} from './capacitat.js';
import { llegirModels, parellVelocitatPinyo } from './models.js';
import { crearPdf } from './pdf.js';
import { prepararGeneracio, pintarGeneracio, phiAnimacio, avancarAnimacio, caixaGeneracio } from './generacio.js';

const $ = (id) => document.getElementById(id);
const CLAU = 'gearcalc.v2';
// z1, z2, m, a, perfil i joc surten de la configuració (CONFIG_PER_DEFECTE a configuracio.js)
// relacioLog: repartiment de partida (s_b1 = s_b2) si en obrir no hi ha equilibri de flexió
const PER_DEFECTE = { relacioLog: 0, velocitatLog: -2 };

// adreça que surt al peu del PDF: la pública si l'aplicació s'executa en local
const URL_PUBLICA = 'https://jordirosg.github.io/GearCalc/';
function urlAplicacio() {
  const { protocol, hostname } = location;
  const local = protocol !== 'https:' || hostname === 'localhost' || hostname === '127.0.0.1'
    || hostname.endsWith('.local') || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(hostname);
  return local ? URL_PUBLICA : new URL('./', location.href).href;
}

const fmt = (dec) => new Intl.NumberFormat('ca-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const f3 = fmt(3).format;
const f4 = fmt(4).format;
const fZeta = (v) => (Number.isFinite(v) ? fmt(3).format(v) : '—'); // '—' si hi ha interferència

// ---------------------------------------------------------------- estat
let config = configPerDefecte();
try {
  config = normalitzarConfig(JSON.parse(localStorage.getItem(CLAU_CONFIG) || 'null'));
} catch { /* emmagatzematge no disponible */ }

// en arrencar: valors per defecte de la configuració i repartiment Equi.Res.; de l'última sessió, només la velocitat
let dades = { ...PER_DEFECTE, ...config.valors };
try {
  const desat = JSON.parse(localStorage.getItem(CLAU) || 'null');
  if (desat && typeof desat === 'object') {
    if (Number.isFinite(desat.velocitatLog)) dades.velocitatLog = desat.velocitatLog;
  }
} catch { /* emmagatzematge no disponible */ }

let parella = null; // últim càlcul vàlid
let errorEntrades = false; // les entrades actuals no donen cap parella: el PDF no les representaria
let camins = null; // Path2D del pinyó i de la roda
let vista = { s: 1, ox: 0, oy: 0 };
let vistaAutomatica = true; // la vista és l'encaix automàtic (l'usuari no ha fet zoom ni l'ha moguda)
let theta = 0; // gir del pinyó (rad)
let mode = 'engranament'; // 'engranament' | 'generacio'
let generacions = null; // dades preparades per a la vista de generació [pinyó, roda]
let rodaGeneracio = 0; // 0 = pinyó, 1 = roda
const animGeneracio = { progres: 0, pausa: 0 }; // estat de l'animació de generació
let animant = false;
let darrerT = 0;
let pendent = false;
let colors = {};
const capes = { primitives: true, base: true, linia: false, contacte: true }; // amb linia, el contacte sempre es veu

const llenc = $('llenc');
const ctx = llenc.getContext('2d');
const LLETRA = getComputedStyle(document.body).fontFamily; // la mateixa a la pàgina, al llenç i als gràfics
if (window.Chart) window.Chart.defaults.font.family = LLETRA;
const grafic = crearGraficLliscament($('grafic-lliscament'));
const graficFlexio = crearGraficFlexio($('grafic-flexio'));

// ---------------------------------------------------------------- entrades
const entrades = { z1: $('z1'), z2: $('z2'), m: $('m'), a: $('a'), joc: $('joc'), perfil: $('perfil'), relacio: $('relacio') };
entrades.z1.value = dades.z1;
entrades.z2.value = dades.z2;
entrades.m.value = dades.m;
entrades.a.value = dades.a;
entrades.joc.value = dades.joc;
entrades.perfil.value = dades.perfil;

/**
 * Col·loca el lliscador a log2(s_b1 / s_b2) = v. Si v surt del rang (±1, és a dir 0,5–2),
 * l'amplia perquè el valor es pugui representar, i actualitza les etiquetes dels extrems.
 */
function posarRelacioLog(v) {
  if (!Number.isFinite(v)) v = 0;
  const el = entrades.relacio;
  const limit = Math.max(1, Math.ceil(Math.abs(v) * 10) / 10);
  el.min = String(-limit);
  el.max = String(limit);
  el.value = String(v);
  $('relacio-min').textContent = f3(2 ** -limit).replace(/0+$/, '').replace(/,$/, '');
  $('relacio-max').textContent = f3(2 ** limit).replace(/0+$/, '').replace(/,$/, '');
}
posarRelacioLog(dades.relacioLog);

function desar() {
  try { localStorage.setItem(CLAU, JSON.stringify(dades)); } catch { /* sense emmagatzematge */ }
}

function llegirEntrades() {
  const num = (el) => (el.value.trim() === '' ? NaN : Number(el.value.replace(',', '.')));
  return {
    z1: num(entrades.z1),
    z2: num(entrades.z2),
    m: num(entrades.m),
    a: num(entrades.a),
    joc: num(entrades.joc),
    perfil: entrades.perfil.value,
    relacioLog: Number(entrades.relacio.value),
    velocitatLog: Number($('velocitat').value),
  };
}

/** Recalcula-ho tot. equilibrar: abans, reparteix els desplaçaments amb Equi.Res. */
function recalcular({ encaixar = false, equilibrar = false } = {}) {
  const e = llegirEntrades();
  mostrarNotaRelacio('');
  if (equilibrar) {
    repartirEquilibri(e);
    e.relacioLog = Number(entrades.relacio.value);
  }
  const relacio = 2 ** e.relacioLog;
  $('relacio-valor').textContent = f3(relacio);
  const a0 = (e.m * (e.z1 + e.z2)) / 2;
  $('a0').textContent = Number.isFinite(a0) ? f3(a0) : '–';
  for (const k of ['z1', 'z2', 'm', 'a', 'joc']) entrades[k].classList.remove('invalid');

  try {
    const nova = calcularParella({ z1: e.z1, z2: e.z2, m: e.m, a: e.a, perfil: e.perfil, relacio, joc: e.joc, saMin: config.flexio.saMin });
    parella = nova;
    errorEntrades = false;
    dades = e;
    desar();
    camins = parella.rodes.map((rw) => crearCami(rw));
    generacions = parella.rodes.map((rw) => prepararGeneracio(rw));
    pintarResultats();
    pintarFabricacio();
    pintarFlexio();
    actualitzarGraficLliscament(grafic, lliscamentEspecific(parella));
    $('extrems-lliscament').textContent =
      `ζ₁ a A = ${fZeta(parella.zeta1A)} · ζ₂ a E = ${fZeta(parella.zeta2E)}`;
    mostrarEstatParella();
    if (encaixar) encaixarTot();
  } catch (err) {
    errorEntrades = true;
    mostrarNotaRelacio(''); // l'error ja explica per què no hi ha equilibri
    const msg = err.message || String(err);
    if (/z1/.test(msg)) entrades.z1.classList.add('invalid');
    if (/z2/.test(msg)) entrades.z2.classList.add('invalid');
    if (/mòdul/i.test(msg)) entrades.m.classList.add('invalid');
    if (/centres/i.test(msg)) entrades.a.classList.add('invalid');
    if (/joc/i.test(msg)) entrades.joc.classList.add('invalid');
    mostrarEstat(msg, true);
    $('avisos').innerHTML = '';
    $('avisos').append(elementAvis({ nivell: 'error', text: msg }));
  }
  pintarCapacitat();
  $('btn-pdf').disabled = errorEntrades;
  dibuixar();
}

/**
 * Posa el lliscador al repartiment d'igual resistència a flexió, o al límit més proper de la zona
 * admissible, i explica si s'ha limitat. Si no hi ha equilibri, el deixa on és i ho avisa.
 * Si les entrades no són vàlides no fa res: l'error el mostra recalcular.
 */
function repartirEquilibri({ z1, z2, m, a, perfil, joc }) {
  let parametres;
  try {
    parametres = parametresParella({ z1, z2, m, a, perfil, joc });
  } catch {
    return;
  }
  const repartiment = repartimentFlexio(parametres, materialFlexio({ z1, z2 }), config.flexio.saMin);
  if (!repartiment) {
    mostrarNotaRelacio("No hi ha cap repartiment d'igual resistència a flexió: es manté l'actual. Revisa la geometria, i el material i la vida (Capacitat de càrrega).", true);
    return;
  }
  const { punt, equilibri, zona, motius } = repartiment;
  posarRelacioLog(Math.log2(punt.relacio));
  if (motius.length) {
    mostrarNotaRelacio(`Equi.Res. limitat: x₁ = ${f4(punt.x1)} en lloc de ${f4(equilibri.x1)}, per evitar ${motius.join(' i ')}. S_F1 / S_F2 = ${f3(punt.relacioSF)}.`);
  } else if (!zona) {
    mostrarNotaRelacio('Cap repartiment evita alhora el soscavament i el cap prim: Equi.Res. no es limita.', true);
  }
}

function mostrarEstatParella() {
  if (!parella) return;
  const [p1, p2] = parella.rodes;
  if (mode === 'generacio') {
    const [nom, w, i] = rodaGeneracio === 0 ? ['del pinyó', p1, '₁'] : ['de la roda', p2, '₂'];
    mostrarEstat(`Generació ${nom} · z${i} = ${w.z} · x${i} = ${f4(w.x)} · perfil ${parella.entrada.perfil}`);
  } else {
    mostrarEstat(`x₁ = ${f4(p1.x)} · x₂ = ${f4(p2.x)} · α_w = ${f3(radAGraus(parella.alphaW))}° · ε_α = ${f3(parella.epsilonAlpha)}`);
  }
}

function mostrarEstat(text, error = false) {
  const el = $('estat');
  el.textContent = text;
  el.classList.toggle('error', error);
}

function elementAvis({ nivell, text }) {
  const li = document.createElement('li');
  li.className = nivell;
  li.textContent = text;
  return li;
}

// Files de les taules: [etiqueta, [valors...], ajuda]. Les fan servir el calaix i el PDF.
function filesResultatsParella() {
  return [
    ['a₀ (mm)', [f3(parella.a0)], AJUDA.a0],
    ['α_w (°)', [f3(radAGraus(parella.alphaW))], AJUDA.alphaW],
    ['x₁ + x₂ (joc nul)', [f4(parella.sumaX)], AJUDA.sumaX],
    ['x₁ + x₂ (amb joc)', [f4(parella.sumaXE)], AJUDA.sumaXE],
    ['Joc j_t a d_w (mm)', [f3(parella.jocTangencial)], AJUDA.jocTangencial],
    ['k · m (mm)', [f4(parella.k * parella.entrada.m)], AJUDA.k],
    ['ε_α', [f3(parella.epsilonAlpha)], AJUDA.epsilonAlpha],
    ['ζ₁ a A (peu del pinyó)', [fZeta(parella.zeta1A)], AJUDA.zeta1A],
    ['ζ₂ a E (peu de la roda)', [fZeta(parella.zeta2E)], AJUDA.zeta2E],
  ];
}

function filesResultatsRodes() {
  const perRoda = (fn) => parella.rodes.map(fn);
  return [
    ['z', perRoda((w) => String(w.z)), AJUDA.z],
    ['x', perRoda((w) => f4(w.x)), AJUDA.x],
    ['x_min (soscavament)', perRoda((w) => f4(w.xMin)), AJUDA.xMin],
    ['d (mm)', perRoda((w) => f3(w.d)), AJUDA.d],
    ['d_b (mm)', perRoda((w) => f3(w.db)), AJUDA.db],
    ['d_w (mm)', perRoda((w) => f3(w.dw)), AJUDA.dw],
    ['d_a (mm)', perRoda((w) => f3(w.da)), AJUDA.da],
    ['d_f (mm)', perRoda((w) => f3(w.df)), AJUDA.df],
    ['d_Nf forma (mm)', perRoda((w) => f3(w.dNf)), AJUDA.dNf],
    ['d inici contacte (mm)', perRoda((w) => (Number.isFinite(w.dSAP) ? f3(w.dSAP) : '—')), AJUDA.dSAP],
    // jocFons[0]: cap del pinyó – fons de la roda; jocFons[1]: cap de la roda – fons del pinyó
    ['Joc de fons al peu c (mm)', [f3(parella.jocFons[1]), f3(parella.jocFons[0])], AJUDA.jocFons],
    ['s (mm)', perRoda((w) => f3(w.s)), AJUDA.s],
    ['s_b (mm)', perRoda((w) => f3(w.sb)), AJUDA.sb],
    ['s_w (mm)', perRoda((w) => f3(w.sw)), AJUDA.sw],
    ['s_a (mm)', perRoda((w) => f3(w.sa)), AJUDA.sa],
  ];
}

/** Dades fabricació: el que cal per tallar i verificar la parella. */
function filesFabricacio() {
  const { m, a, perfil, joc } = parella.entrada;
  const cotes = parella.rodes.map((w) => cotaFabricacio(w));
  const perRoda = (fn) => parella.rodes.map(fn);
  const fora = ['pinyó', 'roda'].filter((_, i) => !cotes[i].dinsFlanc);
  return {
    parella: [
      ['Perfil', [nomPerfil(perfil)], AJUDA.perfil],
      ['Mòdul m (mm)', [f3(m)], ''],
      ['Dist. centres a (mm)', [f3(a)], ''],
      ['Joc j_n (mm)', [f3(joc)], AJUDA.joc],
    ],
    rodes: [
      ['z', perRoda((w) => String(w.z)), AJUDA.z],
      ['x', perRoda((w) => f4(w.x)), AJUDA.x],
      ['d_a exterior (mm)', perRoda((w) => f3(w.da)), AJUDA.da],
      ['k (dents de mesura)', cotes.map((c) => String(c.k)), AJUDA.kMesura],
      ['W_k cota sobre k dents (mm)', cotes.map((c) => f3(c.W)), AJUDA.W],
      ['d tangència (mm)', cotes.map((c) => f3(c.dTangencia)), AJUDA.dTangencia],
      ['d referència (mm)', perRoda((w) => f3(w.d)), AJUDA.d],
    ],
    nota: fora.length
      ? `Atenció: a la ${fora.join(' i a la ')} cap k fa tocar els plans dins el flanc d'evolvent; la cota no és fiable.`
      : '',
  };
}

/** Valors d'entrada, per al PDF. */
function filesEntrades() {
  const { z1, z2, m, a, perfil, joc, relacio } = parella.entrada;
  return [
    ['Dents pinyó z₁', [String(z1)]],
    ['Dents roda z₂', [String(z2)]],
    ['Mòdul m (mm)', [f3(m)]],
    ['Dist. centres a (mm)', [f3(a)]],
    ['Joc j_n (mm)', [f3(joc)]],
    ['Perfil de referència', [nomPerfil(perfil)]],
    ['s_b1 / s_b2', [f3(relacio)]],
  ];
}

// una fila pot portar, al final, una classe CSS
const htmlFiles = (files) => files
  .map(([n, v, ajuda, classe = '']) => `<tr class="${classe}"><td>${etiqueta(n, ajuda)}</td>${v.map((x) => `<td>${x}</td>`).join('')}</tr>`)
  .join('');
const CAP_RODES = '<thead><tr><th></th><th class="pinyo">Pinyó</th><th class="roda">Roda</th></tr></thead>';

function pintarResultats() {
  const llista = $('avisos');
  llista.innerHTML = '';
  if (parella.avisos.length === 0) llista.append(elementAvis({ nivell: 'ok', text: 'Sense avisos.' }));
  for (const a of parella.avisos) llista.append(elementAvis(a));
  $('taula-parella').innerHTML = htmlFiles(filesResultatsParella());
  $('taula-rodes').innerHTML = `${CAP_RODES}<tbody>${htmlFiles(filesResultatsRodes())}</tbody>`;
}

function pintarFabricacio() {
  const f = filesFabricacio();
  $('taula-fabricacio-parella').innerHTML = htmlFiles(f.parella);
  $('taula-fabricacio').innerHTML = `${CAP_RODES}<tbody>${htmlFiles(f.rodes)}</tbody>`;
  $('nota-fabricacio').textContent = f.nota;
  $('nota-fabricacio').hidden = !f.nota;
}

/** Material i vida de la capacitat de càrrega, en les unitats de flexio.js. */
function materialFlexio({ z1, z2 }) {
  const { sigmaFlim1, sigmaFlim2, corbaYN } = config.flexio;
  const { n1, hores, us, tipusAcer1, tipusAcer2 } = config.capacitat;
  const [, N2] = ciclesVida({ z1, z2, n1, hores, us });
  return { sigmaFlim1, sigmaFlim2, tipusAcer1, tipusAcer2, N2, corbaYN };
}

function pintarFlexio() {
  const dades = corbesFlexio(parella, materialFlexio(parella.entrada), config.flexio.saMin);
  actualitzarGraficFlexio(graficFlexio, dades);
  const { punts, equilibri, actual } = dades;
  $('nota-flexio').textContent = punts.length
    ? [
      equilibri ? `○ Equilibri: x₁ = ${f4(equilibri.x1)}` : 'Sense equilibri',
      actual ? `┆ Actual: x₁ = ${f4(actual.x1)}, S_F1 / S_F2 = ${f3(actual.relacioSF)}` : '┆ Actual: sense engranament vàlid',
      'Ombrejat: soscavament o cap prim',
    ].join(' · ')
    : 'No hi ha cap repartiment amb engranament vàlid (ε_α > 1).';
}

// ---------------------------------------------------------------- ajuda de les taules
const AJUDA = {
  flexioPinyo: 'Força i parell al pinyó que admet el peu de la dent del pinyó (ISO 6336-3, mètode B), amb S_Fmin.',
  flexioRoda: 'Força i parell al pinyó que admet el peu de la dent de la roda (ISO 6336-3, mètode B), amb S_Fmin.',
  pitting: 'Força i parell al pinyó que admeten els flancs (ISO 6336-2), amb S_Hmin. És el valor de la roda més desfavorable, indicada entre parèntesis. Z_N = 1 a vida llarga només val amb lubricació, material i fabricació òptims.',
  velocitat: 'Velocitat tangencial sobre el diàmetre de referència: v = π · d₁ · n₁ / 60000.',
  Kv: 'Factor dinàmic (AGMA), segons la velocitat i la qualitat Q_v.',
  FtAdm: 'La més petita de les tres forces, sobre el diàmetre de referència. És nominal: K_A ja hi està descomptat.',
  T1Adm: 'Parell nominal admissible al pinyó: T₁ = F_t · d₁ / 2000.',
  T2Adm: 'Parell a la roda, sense pèrdues: T₂ = T₁ · z₂ / z₁.',
  PAdm: 'Potència nominal admissible: P = T₁ · n₁ / 9550.',
  SF: 'Coeficient de seguretat a flexió amb el parell entrat. Ha de ser ≥ S_Fmin.',
  SH: 'Coeficient de seguretat a pitting amb el parell entrat, de la roda més desfavorable. Ha de ser ≥ S_Hmin. Varia amb l\'arrel del parell.',
  flexio: "Eix vertical: Y_F · Y_S (ISO 6336-3), sense unitats. La tensió al peu és σ_F = F_t / (b · m) · Y_F · Y_S: com més avall, menys tensió. El valor del pinyó es multiplica per σ_FP2 / σ_FP1 (σ_FP = σ_Flim · Y_N) per comparar-lo amb el de la roda. On es creuen les corbes, S_F1 = S_F2; la roda de la corba més alta és la més feble.",
  perfil: 'Perfil de referència de la cremallera generadora: A, B, C i D són de la ISO 53:1998 (h_aP = 1 m). S (Stub, dent rebaixada) no és de la norma: és el C amb h_aP i h_fP multiplicats per 0,8 (h_aP = 0,8 m, h_fP = 1 m). α_P = 20°.',
  joc: 'Joc normal entre flancs: el que deixa la parella muntada a la distància a.',
  kMesura: "Nombre de dents que abraça el micròmetre de plats. S'escull el que té les zones de tangència més llargues: el tram de flanc que recorren els plats quan el micròmetre bascula, tocant sempre l'evolvent (entre d_Nf i el cap) als dos costats.",
  W: 'Cota sobre k dents (Wildhaber): W_k = m cos α [(k − 0,5) π + z inv α] + 2 x m sin α. Inclou l\'aprimament pel joc.',
  dTangencia: 'Diàmetre on els plats del micròmetre toquen els flancs: d = √(d_b² + W_k²).',
  a0: 'Distància entre centres sense desplaçament: a₀ = m (z₁ + z₂) / 2.',
  alphaW: "Angle de pressió de funcionament. Surt de la distància entre centres: cos α_w = a₀ cos α / a. Amb a = a₀ val 20°.",
  sumaX: 'Suma de desplaçaments que dona joc nul a la distància entre centres a. Fixada per a; el lliscador només la reparteix entre pinyó i roda.',
  sumaXE: "Suma dels desplaçaments de generació, amb el joc: x₁ + x₂ = suma de joc nul − j_n / (2 m sin α). L'eina s'apropa i aprima les dues dents.",
  jocTangencial: 'Joc entre flancs mesurat en arc sobre les circumferències primitives de funcionament. j_n = j_t · cos α_w.',
  k: "Escurçament de cap (k · m ≤ 0). Retalla el diàmetre de cap perquè el joc de fons continuï valent c_P quan a ≠ a₀.",
  epsilonAlpha: "Grau de recobriment: nombre mitjà de parells de dents en contacte. Ha de ser > 1; recomanable ≥ 1,1–1,2.",
  jocFons: "Separació radial entre el fons d'aquesta roda i el cap de la conjugada. Ha de coincidir amb c_P de la cremallera (0,25 m; 0,40 m al perfil D; 0,20 m al perfil S).",
  zeta1A: "Lliscament específic del pinyó a l'inici del contacte (A), al seu peu: el valor més desfavorable del pinyó. Convé que |ζ₁ a A| i |ζ₂ a E| siguin semblants; es reparteixen amb el lliscador s_b1 / s_b2.",
  zeta2E: "Lliscament específic de la roda al final del contacte (E), al seu peu: el valor més desfavorable de la roda. Si |ζ₁ a A| és més gran, dona més desplaçament al pinyó (x₁ més gran).",
  z: 'Nombre de dents.',
  x: "Coeficient de desplaçament del perfil: quant s'aparta la cremallera en tallar, en múltiples de m (ja inclou l'aprimament pel joc). Positiu = cap enfora: dent més gruixuda al peu i més punxeguda al cap.",
  xMin: "Desplaçament mínim perquè el cap arrodonit de la cremallera no soscavi el peu de la dent. Si x < x_min, hi ha soscavament.",
  d: 'Diàmetre de referència, d = z · m. És la circumferència sobre la qual rodola la cremallera en tallar.',
  db: "Diàmetre base, d_b = d · cos 20°. L'evolvent neix en aquesta circumferència; per sota no hi pot haver evolvent.",
  dw: 'Diàmetre primitiu de funcionament: les circumferències que rodolen sense lliscar en engranar. d_w1 / 2 + d_w2 / 2 = a.',
  da: "Diàmetre de cap (exterior). Inclou l'escurçament de cap k · m.",
  df: "Diàmetre de fons (peu), on arriba el cap de la cremallera: d_f = d − 2 (h_fP − x · m).",
  dNf: "Diàmetre de forma del peu: on comença l'evolvent. Per sota hi ha l'acord deixat per l'arrodoniment de la cremallera.",
  dSAP: "Diàmetre on comença el contacte amb l'altra roda (SAP), determinat pel cap de la roda conjugada. Ha de ser ≥ d_Nf; si no, hi ha interferència.",
  s: 'Gruix de la dent, mesurat en arc, sobre el diàmetre de referència d.',
  sb: 'Gruix de la dent sobre la circumferència base. La seva relació entre pinyó i roda és la que fixa el lliscador s_b1 / s_b2.',
  sw: 'Gruix sobre el diàmetre primitiu de funcionament. Amb joc nul, s_w1 + s_w2 = pas de funcionament (π · d_w / z).',
  sa: "Gruix de la dent al cap (sobre d_a). Hi ha avís si és més petit que el mínim de Configuració (Fatiga i gruix al cap); si s'anul·la, la dent és punxeguda.",
};

// ajuda dels camps de la capacitat de càrrega: per clau, o sense l'1 o el 2 final si és igual a les dues rodes
const AJUDA_CAMPS = {
  b1: 'Amplada de dent del pinyó. Es calcula amb la més petita de les dues: b = min(b₁, b₂). Hi ha avís si b és fora de 8–15 mm o si b / d₁ > 1,2.',
  b2: 'Amplada de dent de la roda. Si es deixa buida, és igual que b₁. Es calcula amb b = min(b₁, b₂).',
  n1: "Velocitat de gir del pinyó. Intervé en els cicles, el factor dinàmic K_v i la potència. Per defecte, 2000 rpm: motor a 6000 rpm i reducció primària de 3. En triar una marxa a Models, es calcula amb la potència, el parell i la reducció primària del model.",
  hores: 'Vida de tot el canvi, sumant totes les marxes. Per defecte, 1000 h: 100 000 km a 100 km/h de mitjana.',
  us: "Part de les hores en què aquesta marxa transmet la potència. Redueix els cicles: N₁ = 60 · n₁ · h · % / 100. Amb el 100 %, la marxa treballa tota la vida (el cas més desfavorable).",
  material: 'Omple σ_Hlim, σ_Flim i les corbes de vida amb valors típics. Amb Manual es poden triar també les corbes de vida, E i ν.',
  sigmaHlim: "Resistència a la pressió de contacte (pitting) del material. Depèn sobretot de la duresa superficial. El parell que admet el pitting varia amb el seu quadrat: un 10 % menys de σ_Hlim el redueix un 19 %.",
  sigmaFlim: 'Resistència a la flexió del peu de la dent. És la tensió límit nominal: el càlcul ja la multiplica per Y_ST = 2. També intervé en Equi.Res.',
  tipusAcer: "Tipus d'acer de les corbes de vida Y_N (flexió) i Z_N (pitting): com més cicles, menys resistència. Totes són d'acer; amb altres materials, el resultat només és orientatiu.",
  E: "Mòdul elàstic. Amb ν dona el factor Z_E de la pressió de contacte. Acer: 206 000 MPa.",
  nu: 'Coeficient de Poisson. Amb E dona el factor Z_E de la pressió de contacte. Acer: 0,3.',
  KA: "Factor d'aplicació: sobrecàrregues que venen de fora de l'engranatge (motor, acceleracions, cops de la transmissió). El parell admissible hi és inversament proporcional. Si el parell que es compara ja les inclou, ha de ser 1.",
  Qv: 'Qualitat del dentat segons l\'AGMA, de 5 a 11: com més alta, més precisió i menys K_v. No és la classe de la ISO 1328, on el número més baix és el més precís.',
  Kbeta: "Repartiment desigual de la càrrega al llarg de l'amplada de la dent (flexió dels eixos, desalineacions). 1 = uniforme. El mateix valor per al pitting (K_Hβ) i la flexió (K_Fβ).",
  Kalpha: "Repartiment desigual de la càrrega entre les parelles de dents en contacte (errors de pas). 1 = ideal. El mateix valor per al pitting (K_Hα) i la flexió (K_Fα).",
  SHmin: "Coeficient de seguretat mínim a pitting, respecte de la pressió de contacte. El parell que admet el pitting varia amb 1 / S_Hmin².",
  SFmin: 'Coeficient de seguretat mínim a flexió. El parell que admet la flexió varia amb 1 / S_Fmin. Sol ser més alt que S_Hmin, perquè trencar una dent és més greu que el pitting.',
  T1: "Parell nominal a l'eix del pinyó que es vol comprovar, sense K_A (el càlcul ja l'aplica). Si ve del motor, cal multiplicar-lo per la reducció primària. És opcional.",
};

// ajuda dels títols de la capacitat de càrrega (atribut data-titol)
const AJUDA_TITOLS = {
  pinyo: 'Engranatge de dalt del dibuix (z₁). És el motor: n₁ i T₁ són els seus, encara que tingui més dents que la roda.',
  roda: 'Engranatge de baix del dibuix (z₂). És el conduït.',
  factors: "Els factors K augmenten la càrrega de càlcul i els coeficients S_Hmin i S_Fmin en limiten l'admissible: com més alts, menys parell admissible.",
  admissibles: 'El parell més petit dels que admeten la flexió de cada roda i el pitting, i la potència que li correspon a la velocitat n₁.',
  comprovacio: "Càlcul invers: a partir d'un parell T₁, dona els coeficients de seguretat a flexió i a pitting.",
};

const AJUDA_CAPCALERES = {
  limitacio: 'Les tres maneres de fallar que es comproven. «Mana» marca la que fixa el parell admissible; en poden manar dues si empaten.',
  Ft: 'Força tangencial nominal admissible, sobre el diàmetre de referència.',
  T1: 'Parell nominal admissible al pinyó amb aquesta limitació: T₁ = F_t · d₁ / 2000.',
  seguretat: 'Resistència dividida per la tensió que provoca el parell entrat, amb tots els factors K aplicats.',
  obtingut: 'Coeficient amb el parell entrat. En vermell (✗) si no arriba al mínim.',
  minim: 'S_Fmin per a la flexió i S_Hmin per al pitting (Factors i seguretat).',
  b: "Amplada amb què es calcula: la més petita de b₁ i b₂.",
  N1: 'Cicles de càrrega de cada dent del pinyó: N₁ = 60 · n₁ · h · % / 100.',
  N2: 'Cicles de càrrega de cada dent de la roda: N₂ = N₁ · z₁ / z₂.',
};

const escapar = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Etiqueta de fila amb tooltip: hover en ordinador, toc (focus) en mòbil. */
function etiqueta(nom, ajuda) {
  if (!ajuda) return nom;
  return `<span class="etiqueta" tabindex="0" data-ajuda="${escapar(ajuda)}" aria-label="${escapar(`${nom}: ${ajuda}`)}">${nom}</span>`;
}

$('titol-flexio').innerHTML = etiqueta('Equilibri de flexió', AJUDA.flexio);

// agrupa entrades ràpides (lliscador) en un càlcul per fotograma: tallar és costós
let calculPendent = null;
function programarCalcul({ encaixar = false, equilibrar = false } = {}) {
  const previ = calculPendent;
  calculPendent = {
    encaixar: encaixar || Boolean(previ && previ.encaixar),
    equilibrar: equilibrar || Boolean(previ && previ.equilibrar),
  };
  if (previ) return;
  requestAnimationFrame(() => {
    const op = calculPendent;
    calculPendent = null;
    recalcular(op);
  });
}
// en canviar la geometria (i EQUILIBREN, a capacitat de càrrega), el repartiment per defecte és el d'igual resistència (Equi.Res.)
for (const k of ['z1', 'z2', 'm']) {
  entrades[k].addEventListener('input', () => programarCalcul({ encaixar: true, equilibrar: true }));
}
for (const k of ['a', 'joc', 'perfil']) entrades[k].addEventListener('input', () => programarCalcul({ equilibrar: true }));
entrades.perfil.addEventListener('change', () => programarCalcul({ equilibrar: true }));
entrades.relacio.addEventListener('input', () => programarCalcul());

$('btn-a0').addEventListener('click', () => {
  const e = llegirEntrades();
  const a0 = (e.m * (e.z1 + e.z2)) / 2;
  if (Number.isFinite(a0)) {
    entrades.a.value = String(+a0.toFixed(6));
    recalcular({ equilibrar: true });
  }
});
$('btn-relacio-1').addEventListener('click', () => {
  posarRelacioLog(0);
  recalcular();
});
$('btn-x-iguals').addEventListener('click', () => {
  if (!parella) return;
  const { z1, z2, alpha } = parella.entrada;
  posarRelacioLog(Math.log2(relacioDesplacamentsIguals(z1, z2, parella.sumaXE, alpha)));
  recalcular();
});

$('btn-equi-res').addEventListener('click', () => recalcular({ equilibrar: true }));

/** Missatge sota els botons de repartiment (buit: s'amaga). */
function mostrarNotaRelacio(text, error = false) {
  $('nota-relacio').textContent = text;
  $('nota-relacio').classList.toggle('error', error);
  $('nota-relacio').hidden = !text;
}

// Lliscador de repartiment: arrossegament relatiu. El valor no salta on es toca i avança
// només una part del que es mou el dit, per poder-lo situar bé en una pantalla tàctil.
const SENSIBILITAT_RELACIO = 0.5; // fracció del recorregut del dit (1 = lliscador normal)
const pista = $('relacio-pista');
let arrossegament = null; // { id, x, valor, inicial }
function posarRelacioArrossegant(valor) {
  const el = entrades.relacio;
  arrossegament.valor = Math.min(Number(el.max), Math.max(Number(el.min), valor));
  el.value = String(arrossegament.valor);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
pista.addEventListener('pointerdown', (ev) => {
  if (arrossegament || ev.button !== 0) return;
  const valor = Number(entrades.relacio.value);
  arrossegament = { id: ev.pointerId, x: ev.clientX, valor, inicial: valor };
  pista.setPointerCapture(ev.pointerId);
});
pista.addEventListener('pointermove', (ev) => {
  if (!arrossegament || ev.pointerId !== arrossegament.id || ev.clientX === arrossegament.x) return;
  const el = entrades.relacio;
  const perPixel = (Number(el.max) - Number(el.min)) / pista.clientWidth;
  const dx = ev.clientX - arrossegament.x;
  arrossegament.x = ev.clientX;
  posarRelacioArrossegant(arrossegament.valor + dx * perPixel * SENSIBILITAT_RELACIO);
});
pista.addEventListener('pointercancel', (ev) => {
  // el navegador ha agafat el gest per desplaçar el calaix: es desfà el canvi
  if (!arrossegament || ev.pointerId !== arrossegament.id) return;
  if (arrossegament.valor !== arrossegament.inicial) posarRelacioArrossegant(arrossegament.inicial);
  arrossegament = null;
});
pista.addEventListener('lostpointercapture', (ev) => {
  if (arrossegament && ev.pointerId === arrossegament.id) arrossegament = null;
});

for (const [id, capa] of [
  ['veure-primitives', 'primitives'], ['veure-base', 'base'], ['veure-linia', 'linia'], ['veure-contacte', 'contacte'],
]) {
  $(id).addEventListener('change', (ev) => {
    capes[capa] = ev.target.checked;
    dibuixar();
  });
}

// ---------------------------------------------------------------- capacitat de càrrega
// σ_Flim és a config.flexio; la resta, a config.capacitat
const capEntrades = Object.fromEntries(
  [...Object.keys(config.capacitat), 'sigmaFlim1', 'sigmaFlim2'].map((k) => [k, $(`cap-${k}`)]),
);
const grupCapacitat = (k) => (k in config.flexio ? config.flexio : config.capacitat);
// dades que canvien l'equilibri de flexió (a més del material)
const EQUILIBREN = /^((sigmaFlim|tipusAcer)[12]|n1|hores|us)$/;

function mostrarCampsManuals() {
  for (const el of document.querySelectorAll('[data-manual]')) {
    el.hidden = config.capacitat[`material${el.dataset.manual}`] !== 'manual';
  }
}

/** Posa els valors de la configuració als camps indicats (per defecte, a tots els del bloc). */
function omplirCapacitat(claus = Object.keys(capEntrades)) {
  for (const k of claus) {
    capEntrades[k].value = String(grupCapacitat(k)[k] ?? '');
    capEntrades[k].classList.remove('invalid');
  }
  mostrarCampsManuals();
}

/** Número amb 4 xifres significatives com a mínim (3 decimals com a màxim). */
const fSig = (v) => fmt(Math.min(3, Math.max(0, 3 - Math.floor(Math.log10(v))))).format(v);

/** Taules de la capacitat admissible i de la comprovació de T₁; capacitat = null les buida. */
function pintarResultatsCapacitat(capacitat) {
  const { T1, n1, SFmin, SHmin } = config.capacitat;
  const taulaSeguretat = $('taula-seguretat');
  const notaSeguretat = $('nota-seguretat');
  taulaSeguretat.innerHTML = '';
  notaSeguretat.textContent = '';
  notaSeguretat.classList.remove('error');
  $('resultats-capacitat').hidden = !capacitat;
  if (!capacitat) {
    if (T1 !== null) notaSeguretat.textContent = 'Es comprovarà quan hi hagi resultats de capacitat.';
    return;
  }

  const noms = {
    flexio1: ['Flexió del pinyó', AJUDA.flexioPinyo],
    flexio2: ['Flexió de la roda', AJUDA.flexioRoda],
    pitting: [`Pitting (${capacitat.rodaPitting === 0 ? 'pinyó' : 'roda'})`, AJUDA.pitting],
  };
  const th = (nom, ajuda) => `<th>${etiqueta(nom, ajuda)}</th>`;
  const { limitacio, Ft: ajudaFt, T1: ajudaT1, seguretat, obtingut, minim } = AJUDA_CAPCALERES;
  $('taula-limitacions').innerHTML = `<thead><tr>${th('Limitació', limitacio)}${th('F_t (N)', ajudaFt)}${th('T₁ (N·m)', ajudaT1)}<th></th></tr></thead><tbody>${
    htmlFiles(capacitat.limitacions.map(({ clau, Ft, T1: T, mana }) => [
      noms[clau][0], [fSig(Ft), fSig(T), mana ? '◀ mana' : ''], noms[clau][1], mana ? 'mana' : '',
    ]))}</tbody>`;
  $('taula-capacitat').innerHTML = htmlFiles([
    ['v (m/s)', [f3(capacitat.dinamic.v)], AJUDA.velocitat],
    ['K_v', [f3(capacitat.dinamic.Kv)], AJUDA.Kv],
    ['F_t admissible (N)', [fSig(capacitat.Ft)], AJUDA.FtAdm],
    ['T₁ admissible (N·m)', [fSig(capacitat.T1)], AJUDA.T1Adm, 'mana'],
    ['T₂ admissible (N·m)', [fSig(capacitat.T2)], AJUDA.T2Adm],
    ['P admissible (kW)', [fSig(capacitat.P)], AJUDA.PAdm, 'mana'],
  ]);

  if (T1 === null) return;
  const minims = [SFmin, SFmin, SHmin];
  const etiquetes = [
    ['S_F1 (flexió del pinyó)', AJUDA.SF], ['S_F2 (flexió de la roda)', AJUDA.SF], ['S_H (pitting)', AJUDA.SH],
  ];
  const coeficients = coeficientsSeguretat(capacitat, T1, config.capacitat);
  const compleix = coeficients.map((S, i) => S >= minims[i] * (1 - 1e-9));
  taulaSeguretat.innerHTML = `<thead><tr>${th('Seguretat', seguretat)}${th('Obtingut', obtingut)}${th('Mínim', minim)}<th></th></tr></thead><tbody>${
    htmlFiles(coeficients.map((S, i) => [
      etiquetes[i][0], [f3(S), f3(minims[i]), compleix[i] ? '✓' : '✗'], etiquetes[i][1], compleix[i] ? '' : 'insuficient',
    ]))}</tbody>`;
  const correcte = compleix.every(Boolean);
  notaSeguretat.classList.toggle('error', !correcte);
  notaSeguretat.textContent = `${correcte ? 'El parell és admissible' : 'El parell supera l\'admissible'} · P = ${fSig(potencia(T1, n1))} kW`;
}

/** Dades derivades, què falta o cal corregir, avisos i resultats de la capacitat de càrrega. */
function pintarCapacitat() {
  const nota = $('nota-capacitat');
  const llistaAvisos = $('avisos-capacitat');
  llistaAvisos.innerHTML = '';
  const invalid = Object.values(capEntrades).some((el) => el.classList.contains('invalid'));
  nota.classList.toggle('error', invalid);
  if (invalid || errorEntrades) {
    nota.textContent = invalid ? 'Corregeix els camps marcats en vermell.' : 'Les dades de la parella no són vàlides.';
    pintarResultatsCapacitat(null);
    return;
  }
  const { b1, b2, n1, hores, us, Qv, sigmaHlim1, sigmaHlim2 } = config.capacitat;
  const b = ampladaEfectiva(b1, b2);
  const [N1, N2] = ciclesVida({ ...parella.entrada, n1, hores, us });
  const milions = (N) => new Intl.NumberFormat('ca-ES', { maximumSignificantDigits: 4 }).format(N / 1e6);
  const falten = [
    [b1, 'b₁'], [sigmaHlim1, 'σ_Hlim del pinyó'], [sigmaHlim2, 'σ_Hlim de la roda'],
  ].filter(([v]) => v === null).map(([, nom]) => nom);
  const capacitat = capacitatParella(parella, { ...config.flexio, ...config.capacitat });
  const noAplicable = !capacitat && !falten.length;
  nota.classList.toggle('error', noAplicable);
  nota.innerHTML = `<span>${[
    ...(b === null ? [] : [`${etiqueta('b', AJUDA_CAPCALERES.b)} = ${f3(b)} mm`]),
    `${etiqueta('N₁', AJUDA_CAPCALERES.N1)} = ${milions(N1)} milions de cicles`,
    `${etiqueta('N₂', AJUDA_CAPCALERES.N2)} = ${milions(N2)} milions`,
    ...(falten.length ? [`Falta: ${falten.join(', ')}`] : []),
    ...(noAplicable ? [escapar('Sense resultat: cal una parella sense errors (vegeu Avisos) i 1 < ε_α < 2')] : []),
  ].join(' · ')}</span>`;
  if (b !== null) {
    const avisos = avisosCapacitat({ b, d1: parella.rodes[0].d, n1, Qv });
    for (const a of avisos) llistaAvisos.append(elementAvis(a));
  }
  pintarResultatsCapacitat(capacitat);
}

/** Valor d'un camp: text als desplegables; als números, null si és buit i es pot deixar buit, o NaN. */
function llegirCapacitat(k, el) {
  if (el.tagName === 'SELECT') return el.value;
  const text = el.value.trim();
  if (text !== '') return Number(text.replace(',', '.'));
  // un número mal escrit també arriba com a text buit
  return CAPACITAT_OPCIONAL.includes(k) && !el.validity.badInput ? null : NaN;
}

for (const [k, el] of Object.entries(capEntrades)) {
  const i = k.slice(-1); // 1 = pinyó, 2 = roda (a les dades del material)
  el.addEventListener('input', () => {
    const v = llegirCapacitat(k, el);
    if (k.startsWith('material')) {
      aplicarMaterial(config, i, v);
      desarConfig();
      if (v === 'manual') { // els valors no canvien
        mostrarCampsManuals();
        return;
      }
      omplirCapacitat(['tipusAcer', 'sigmaHlim', 'sigmaFlim', 'E', 'nu'].map((n) => n + i));
      programarCalcul({ equilibrar: true });
      return;
    }
    const grup = grupCapacitat(k);
    const valid = grup === config.flexio ? flexioValid(k, v) : capacitatValid(k, v);
    const canvia = valid && grup[k] !== v;
    el.classList.toggle('invalid', !valid);
    if (canvia) {
      grup[k] = v;
      if (/^(sigma[HF]lim|tipusAcer|E|nu)[12]$/.test(k)) {
        config.capacitat[`material${i}`] = 'manual';
        capEntrades[`material${i}`].value = 'manual';
        mostrarCampsManuals();
      }
      desarConfig();
    }
    if (canvia && EQUILIBREN.test(k)) programarCalcul({ equilibrar: true });
    else pintarCapacitat();
  });
}
omplirCapacitat();

// tooltips de les etiquetes dels camps i dels títols
for (const [k, el] of Object.entries(capEntrades)) {
  const text = el.labels[0].firstChild;
  const nom = text.textContent.trim();
  el.setAttribute('aria-label', nom); // sense el text de l'ajuda
  const plantilla = document.createElement('template');
  plantilla.innerHTML = etiqueta(nom, AJUDA_CAMPS[k] ?? AJUDA_CAMPS[k.slice(0, -1)]);
  text.replaceWith(plantilla.content);
}
for (const el of document.querySelectorAll('#bloc-capacitat [data-titol]')) {
  el.innerHTML = etiqueta(el.textContent, AJUDA_TITOLS[el.dataset.titol]);
}
$('bloc-capacitat').addEventListener('click', (ev) => {
  // en tocar l'etiqueta d'un camp, el focus no ha de passar al camp: tancaria el tooltip
  if (ev.target.closest('label .etiqueta')) ev.preventDefault();
});

// ---------------------------------------------------------------- calaix
// blocs plegables; l'estat es recorda en aquest navegador
const CLAU_UI = 'gearcalc.ui';
const BLOCS = {
  capacitatOberta: $('bloc-capacitat'),
  resultatsOberts: $('bloc-resultats'),
  fabricacioOberts: $('bloc-fabricacio'),
  graficsOberts: $('bloc-grafics'),
};
try {
  const ui = JSON.parse(localStorage.getItem(CLAU_UI) || '{}');
  for (const [clau, bloc] of Object.entries(BLOCS)) if (ui[clau] === false) bloc.open = false;
} catch { /* emmagatzematge no disponible */ }
for (const bloc of Object.values(BLOCS)) {
  bloc.addEventListener('toggle', () => {
    try {
      const estat = Object.fromEntries(Object.entries(BLOCS).map(([clau, b]) => [clau, b.open]));
      localStorage.setItem(CLAU_UI, JSON.stringify(estat));
    } catch { /* sense emmagatzematge */ }
  });
}
// calaixos: Dades i Configuració (només un d'obert alhora)
const calaixos = { dades: [$('calaix'), $('btn-calaix')], config: [$('configuracio'), $('btn-config')] };
function obrirCalaix(obrir, quin = 'dades') {
  for (const [nom, [el, boto]] of Object.entries(calaixos)) {
    const ara = obrir && nom === quin;
    el.classList.toggle('obert', ara);
    el.setAttribute('aria-hidden', String(!ara));
    boto.setAttribute('aria-expanded', String(ara));
  }
}
const obert = (quin) => calaixos[quin][0].classList.contains('obert');
$('btn-calaix').addEventListener('click', () => obrirCalaix(!obert('dades'), 'dades'));
$('btn-config').addEventListener('click', () => {
  if (!obert('config')) omplirConfig();
  obrirCalaix(!obert('config'), 'config');
});
$('btn-tancar').addEventListener('click', () => obrirCalaix(false));
$('btn-tancar-config').addEventListener('click', () => obrirCalaix(false));
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !$('models').open) obrirCalaix(false); // si hi ha la finestra de models, només es tanca ella
});

// ---------------------------------------------------------------- models de motocicleta
const finestraModels = $('models');
let models = []; // contingut de models.json

function mostrarNotaModels(text, error = false) {
  $('nota-models').textContent = text;
  $('nota-models').classList.toggle('error', error);
}

/** Obre la finestra i torna a llegir models.json, que pot haver canviat. */
async function obrirModels() {
  if (finestraModels.open) return;
  finestraModels.showModal();
  if (!models.length) {
    $('capcalera-marxes').hidden = true;
    mostrarNotaModels('Carregant…');
  }
  let error = '';
  try {
    const resposta = await fetch('models.json', { cache: 'no-cache' });
    if (!resposta.ok) throw new Error(`error ${resposta.status}`);
    models = llegirModels(await resposta.text());
  } catch (err) {
    models = [];
    error = `No s'han pogut carregar els models: ${err.message || err}`;
  }
  const triat = $('model').selectedOptions[0]?.textContent; // es manté el model triat
  $('model').replaceChildren(...models.map(({ nom }, i) => new Option(nom, i, false, nom === triat)));
  pintarMarxes();
  mostrarNotaModels(error || "Toca una marxa per copiar-la a Dades, amb el % d'ús, T₁ i n₁. El joc i el perfil no canvien.", Boolean(error));
}

function pintarMarxes() {
  const model = models[$('model').value];
  const marxes = model ? model.marxes : [];
  const valor = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: 3 }).format;
  $('capcalera-marxes').hidden = !model;
  $('marxes').replaceChildren(...marxes.map((g, k) => {
    const boto = document.createElement('button');
    boto.type = 'button';
    boto.className = 'fila-marxa';
    const textos = [`${k + 1}a`, ...[g.z1, g.z2, g.m, model.a].map((v) => valor(v)), g.tpc === undefined ? '–' : valor(g.tpc)];
    boto.setAttribute('aria-label', `${textos[0]} marxa: z₁ ${textos[1]}, z₂ ${textos[2]}, mòdul ${textos[3]}, distància entre centres ${textos[4]}, ${
      g.tpc === undefined ? "sense % d'ús" : `ús ${textos[5]} %`}`);
    boto.append(...textos.map((text, i) => {
      const span = document.createElement('span');
      span.textContent = text;
      span.className = ['', 'pinyo', 'roda'][i] ?? '';
      return span;
    }));
    boto.addEventListener('click', () => copiarMarxa(model, g));
    return boto;
  }));
}

/**
 * Posa z1, z2, m, a, el % d'ús de la marxa, i T₁ i n₁ del model a Dades (el joc i el perfil es mantenen)
 * i obre el calaix. Si no hi ha % d'ús, o T₁ i n₁, es manté el que hi hagi.
 */
function copiarMarxa(model, { z1, z2, m, tpc }) {
  for (const [k, v] of Object.entries({ z1, z2, m, a: model.a })) entrades[k].value = String(v);
  const capacitat = { ...parellVelocitatPinyo(model), ...(tpc !== undefined && { us: tpc }) };
  Object.assign(config.capacitat, capacitat);
  omplirCapacitat(Object.keys(capacitat));
  desarConfig();
  finestraModels.close();
  obrirCalaix(true, 'dades');
  recalcular({ encaixar: true, equilibrar: true });
}

$('btn-models').addEventListener('click', obrirModels);
$('btn-tancar-models').addEventListener('click', () => finestraModels.close());
$('model').addEventListener('change', pintarMarxes);
finestraModels.addEventListener('click', (ev) => {
  // un clic al fons també arriba a la finestra: es tanca si és fora del seu rectangle
  if (ev.target !== finestraModels) return;
  const { left, right, top, bottom } = finestraModels.getBoundingClientRect();
  if (ev.clientX < left || ev.clientX > right || ev.clientY < top || ev.clientY > bottom) finestraModels.close();
});

// ---------------------------------------------------------------- configuració
function desarConfig() {
  try { localStorage.setItem(CLAU_CONFIG, JSON.stringify(config)); } catch { /* sense emmagatzematge */ }
}

const sistemaFosc = matchMedia('(prefers-color-scheme: dark)');
const temaActual = () => temaEfectiu(config.tema, sistemaFosc.matches);

/** Aplica el tema i els colors de dibuix (variables CSS) i redibuixa. */
function aplicarTema() {
  const tema = temaActual();
  const arrel = document.documentElement;
  arrel.dataset.tema = tema;
  const col = colorsTema(config, tema);
  for (const [k, variable] of Object.entries(VARIABLE_CSS)) arrel.style.setProperty(variable, col[k]);
  arrel.style.setProperty('--pinyo-brut', colorBrut(col.pinyoFarciment));
  arrel.style.setProperty('--roda-brut', colorBrut(col.rodaFarciment));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(arrel).getPropertyValue('--fons').trim();
  llegirColors();
  actualitzarColorsGrafic(grafic);
  actualitzarColorsGrafic(graficFlexio);
  dibuixar();
}

const cfgValors = { z1: $('cfg-z1'), z2: $('cfg-z2'), m: $('cfg-m'), a: $('cfg-a'), joc: $('cfg-joc'), perfil: $('cfg-perfil') };
const cfgFlexio = { corbaYN: $('cfg-corbaYN'), saMin: $('cfg-saMin') };

/** Posa la configuració actual als controls de la pantalla de configuració. */
function omplirConfig() {
  for (const [k, el] of Object.entries(cfgValors)) {
    el.value = String(config.valors[k]);
    el.classList.remove('invalid');
  }
  for (const [k, el] of Object.entries(cfgFlexio)) {
    el.value = String(config.flexio[k]);
    el.classList.remove('invalid');
  }
  for (const r of document.querySelectorAll('input[name="cfg-tema"]')) r.checked = r.value === config.tema;
  const tema = temaActual();
  $('cfg-colors-tema').textContent = `· tema ${tema}`;
  const col = colorsTema(config, tema);
  for (const el of document.querySelectorAll('[data-color]')) el.value = separarHex(col[el.dataset.color]).color;
  for (const el of document.querySelectorAll('[data-opacitat]')) el.value = String(separarHex(col[el.dataset.opacitat]).opacitat);
}

for (const [k, el] of Object.entries(cfgValors)) {
  el.addEventListener('input', () => {
    const v = k === 'perfil' ? el.value : Number(el.value.replace(',', '.'));
    const valid = k === 'perfil'
      || (['z1', 'z2'].includes(k) ? Number.isInteger(v) && v >= 5 : Number.isFinite(v) && (k === 'joc' ? v >= 0 : v > 0));
    el.classList.toggle('invalid', !valid);
    if (!valid || el.value.trim() === '') return;
    config.valors[k] = v;
    desarConfig();
  });
}
for (const [k, el] of Object.entries(cfgFlexio)) {
  el.addEventListener('input', () => {
    const buit = el.value.trim() === '';
    const v = k === 'corbaYN' ? el.value : Number(el.value.replace(',', '.'));
    const valid = !buit && flexioValid(k, v);
    el.classList.toggle('invalid', !valid);
    if (!valid) return;
    config.flexio[k] = v;
    desarConfig();
    programarCalcul({ equilibrar: true }); // la corba Y_N canvia l'equilibri; s_a mínim, la zona admissible
  });
}
$('btn-cfg-actuals').addEventListener('click', () => {
  const e = llegirEntrades();
  for (const k of ['z1', 'z2', 'm', 'a', 'perfil']) config.valors[k] = e[k];
  if (Number.isFinite(e.joc)) config.valors.joc = e.joc;
  config = normalitzarConfig(config);
  desarConfig();
  omplirConfig();
});
$('btn-cfg-aplicar').addEventListener('click', () => {
  aplicarValorsConfig();
  obrirCalaix(true, 'dades');
});
function aplicarValorsConfig() {
  for (const k of ['z1', 'z2', 'm', 'a', 'perfil']) entrades[k].value = String(config.valors[k]);
  if (entrades.joc) entrades.joc.value = String(config.valors.joc);
  aplicarTema();
  recalcular({ encaixar: true, equilibrar: true });
}

for (const r of document.querySelectorAll('input[name="cfg-tema"]')) {
  r.addEventListener('change', () => {
    config.tema = r.value;
    desarConfig();
    aplicarTema();
    omplirConfig();
  });
}
function canviColor(clau) {
  const tema = temaActual();
  const color = document.querySelector(`[data-color="${clau}"]`).value;
  const op = document.querySelector(`[data-opacitat="${clau}"]`);
  config.colors[tema][clau] = unirHex(color, op ? Number(op.value) : 1);
  desarConfig();
  aplicarTema();
}
for (const el of document.querySelectorAll('[data-color]')) el.addEventListener('input', () => canviColor(el.dataset.color));
for (const el of document.querySelectorAll('[data-opacitat]')) el.addEventListener('input', () => canviColor(el.dataset.opacitat));
$('btn-cfg-colors').addEventListener('click', () => {
  config.colors[temaActual()] = {};
  desarConfig();
  aplicarTema();
  omplirConfig();
});
$('btn-cfg-tot').addEventListener('click', () => {
  config = configPerDefecte();
  desarConfig();
  aplicarTema();
  omplirConfig();
  omplirCapacitat();
  programarCalcul({ equilibrar: true }); // el material i la vida poden haver canviat
});

// ---------------------------------------------------------------- dibuix
function llegirColors() {
  const cs = getComputedStyle(document.documentElement);
  const c = (n) => cs.getPropertyValue(n).trim();
  colors = {
    fons: c('--fons'),
    pinyo: c('--pinyo'),
    pinyoFarciment: c('--pinyo-farciment'),
    roda: c('--roda'),
    rodaFarciment: c('--roda-farciment'),
    auxiliar: c('--auxiliar'),
    linia: c('--linia-engranament'),
    eina: c('--eina'),
    einaFarciment: c('--eina-farciment'),
    pinyoBrut: c('--pinyo-brut'),
    rodaBrut: c('--roda-brut'),
    contacte: c('--contacte'),
  };
}
sistemaFosc.addEventListener('change', () => {
  aplicarTema();
  if (obert('config')) omplirConfig();
});

function crearCami(rw) {
  const xy = contornRoda(rw.flanc, rw.z);
  const p = new Path2D();
  p.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
  p.closePath();
  // forat central
  const rForat = Math.min(0.3 * (rw.df / 2), 4 * rw.m);
  p.moveTo(rForat, 0);
  p.arc(0, 0, rForat, 0, 2 * Math.PI);
  return p;
}

function mida() {
  const dpr = window.devicePixelRatio || 1;
  const w = llenc.clientWidth;
  const h = llenc.clientHeight;
  if (llenc.width !== Math.round(w * dpr) || llenc.height !== Math.round(h * dpr)) {
    llenc.width = Math.round(w * dpr);
    llenc.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}

function encaixarCaixa({ xMin, xMax, yMin, yMax }) {
  const { w, h } = mida();
  const s = 0.92 * Math.min(w / (xMax - xMin), (h - 60) / (yMax - yMin));
  vista = { s, ox: w / 2 - s * ((xMin + xMax) / 2), oy: h / 2 + s * ((yMin + yMax) / 2) };
  vistaAutomatica = true;
  dibuixar();
}

function encaixarTot() {
  if (!parella) return;
  if (mode === 'generacio') {
    encaixarCaixa(caixaGeneracio(generacions[rodaGeneracio]));
    return;
  }
  const { w, h } = mida();
  const [p, r] = parella.rodes;
  const a = parella.entrada.a;
  const ra1 = p.da / 2;
  const ra2 = r.da / 2;
  const amplada = 2 * Math.max(ra1, ra2);
  const yDalt = a / 2 + ra1;
  const yBaix = -a / 2 - ra2;
  const alcada = yDalt - yBaix;
  const s = 0.92 * Math.min(w / amplada, (h - 60) / alcada);
  vista = { s, ox: w / 2, oy: h / 2 + s * ((yDalt + yBaix) / 2) };
  vistaAutomatica = true;
  dibuixar();
}

function encaixarEngranament() {
  if (!parella) return;
  const { w, h } = mida();
  if (mode === 'generacio') {
    // buit tallat per la dent 0 de l'eina, al voltant de la línia de rodolament
    const { m } = parella.entrada;
    const r = generacions[rodaGeneracio].r;
    const s = Math.min(w, h) / (7 * m);
    vista = { s, ox: w / 2, oy: h / 2 + s * (r - 0.5 * m) };
    vistaAutomatica = false;
    dibuixar();
    return;
  }
  const yC = parella.entrada.a / 2 - parella.rodes[0].dw / 2;
  const s = Math.min(w, h) / (6 * parella.entrada.m);
  vista = { s, ox: w / 2, oy: h / 2 + s * yC };
  vistaAutomatica = false;
  dibuixar();
}

function dibuixar() {
  if (pendent) return;
  pendent = true;
  requestAnimationFrame(pintar);
}

function pintar(t) {
  pendent = false;
  const { w, h, dpr } = mida();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = colors.fons;
  ctx.fillRect(0, 0, w, h);
  if (!parella || !camins) return;

  const dt = animant && darrerT ? (t - darrerT) / 1000 : 0;
  darrerT = animant ? t : 0;

  const { s, ox, oy } = vista;
  const px = 1 / s; // un píxel CSS en mm
  ctx.setTransform(dpr * s, 0, 0, -dpr * s, dpr * ox, dpr * oy);

  if (mode === 'generacio') {
    const g = generacions[rodaGeneracio];
    avancarAnimacio(g, animGeneracio, dt, velocitat());
    const esPinyo = rodaGeneracio === 0;
    pintarGeneracio(ctx, g, {
      animant,
      phi: phiAnimacio(g, animGeneracio.progres),
      px,
      pxPerMm: s * dpr,
      colors: {
        ...colors,
        peca: esPinyo ? colors.pinyo : colors.roda,
        pecaFarciment: esPinyo ? colors.pinyoFarciment : colors.rodaFarciment,
        pecaBrut: esPinyo ? colors.pinyoBrut : colors.rodaBrut,
      },
      camiRoda: camins[rodaGeneracio],
      etiqueta: (x, y, text, color, alineacio = 'left') => {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = color;
        ctx.font = `12px ${LLETRA}`;
        ctx.textAlign = alineacio;
        ctx.textBaseline = 'bottom';
        ctx.fillText(text, ox + s * x, oy - s * y - 3);
        ctx.restore();
      },
    });
    if (animant) dibuixar();
    return;
  }

  theta += dt * velocitat() * ((2 * Math.PI) / parella.entrada.z1 / 1.5);

  const [p, r] = parella.rodes;
  const a = parella.entrada.a;
  const y1 = a / 2;
  const y2 = -a / 2;
  const rw1 = p.dw / 2;
  const rw2 = r.dw / 2;

  // rodes: el pinyó amb una dent cap a la roda; la roda amb un buit cap al pinyó (i mig joc)
  const [angle1, angle2] = anglesParella(parella, theta);
  pintarRoda(camins[0], 0, y1, angle1, colors.pinyo, colors.pinyoFarciment, px);
  pintarRoda(camins[1], 0, y2, angle2, colors.roda, colors.rodaFarciment, px);

  ctx.lineWidth = px;
  if (capes.primitives) {
    ctx.strokeStyle = colors.auxiliar;
    ctx.setLineDash([8 * px, 5 * px]);
    cercle(0, y1, rw1);
    cercle(0, y2, rw2);
  }
  if (capes.base) {
    ctx.strokeStyle = colors.auxiliar;
    ctx.setLineDash([2 * px, 4 * px]);
    cercle(0, y1, p.db / 2);
    cercle(0, y2, r.db / 2);
  }
  ctx.setLineDash([]);

  // línia d'acció: només la activa, el pinyó gira en sentit antihorari i és el motor
  const la = liniaAccio(parella);
  if (capes.linia) {
    ctx.strokeStyle = colors.linia;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = px;
    segment(la.T1, la.T2);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.8 * px;
    segment(la.punt(parella.gA), la.punt(parella.gE));
    ctx.fillStyle = colors.linia;
    ctx.beginPath();
    ctx.arc(la.C[0], la.C[1], 3.5 * px, 0, 2 * Math.PI);
    ctx.fill();
  }

  // punts de contacte sobre el flanc del pinyó: apareixen a A i desapareixen a E.
  // Amb la línia d'engranament es veuen sempre
  if (capes.contacte || capes.linia) {
    ctx.fillStyle = colors.contacte;
    ctx.strokeStyle = colors.fons;
    ctx.lineWidth = 1.5 * px;
    for (const g of contactesActius(parella, theta)) {
      const [x, y] = la.punt(g);
      ctx.beginPath();
      ctx.arc(x, y, 4.5 * px, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }

  // centres
  ctx.strokeStyle = colors.auxiliar;
  ctx.lineWidth = px;
  for (const yc of [y1, y2]) {
    segment([-8 * px, yc], [8 * px, yc]);
    segment([0, yc - 8 * px], [0, yc + 8 * px]);
  }

  if (animant) dibuixar();
}

function pintarRoda(cami, cx, cy, angle, colorTrac, farciment, px) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = farciment;
  ctx.fill(cami, 'evenodd');
  ctx.strokeStyle = colorTrac;
  ctx.lineWidth = 1.4 * px;
  ctx.lineJoin = 'round';
  ctx.stroke(cami);
  ctx.restore();
}

function cercle(cx, cy, r) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.stroke();
}

function segment(a, b) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

// ---------------------------------------------------------------- navegació
function zoomA(px, py, factor) {
  const wx = (px - vista.ox) / vista.s;
  const wy = (vista.oy - py) / vista.s;
  const s = Math.min(Math.max(vista.s * factor, 1e-3), 1e5);
  vista = { s, ox: px - wx * s, oy: py + wy * s };
  vistaAutomatica = false;
  dibuixar();
}

const punters = new Map();
llenc.addEventListener('pointerdown', (ev) => {
  llenc.setPointerCapture(ev.pointerId);
  punters.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
});
llenc.addEventListener('pointermove', (ev) => {
  const previ = punters.get(ev.pointerId);
  if (!previ) return;
  if (punters.size === 1) {
    vista.ox += ev.clientX - previ.x;
    vista.oy += ev.clientY - previ.y;
    vistaAutomatica = false;
    punters.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    dibuixar();
  } else if (punters.size === 2) {
    const [ida, idb] = [...punters.keys()];
    const altre = punters.get(ida === ev.pointerId ? idb : ida);
    const dAbans = Math.hypot(previ.x - altre.x, previ.y - altre.y);
    const mAbans = { x: (previ.x + altre.x) / 2, y: (previ.y + altre.y) / 2 };
    punters.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const dAra = Math.hypot(ev.clientX - altre.x, ev.clientY - altre.y);
    const mAra = { x: (ev.clientX + altre.x) / 2, y: (ev.clientY + altre.y) / 2 };
    vista.ox += mAra.x - mAbans.x;
    vista.oy += mAra.y - mAbans.y;
    if (dAbans > 0) zoomA(mAra.x, mAra.y, dAra / dAbans);
  }
});
const deixar = (ev) => punters.delete(ev.pointerId);
llenc.addEventListener('pointerup', deixar);
llenc.addEventListener('pointercancel', deixar);
llenc.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  zoomA(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * 0.0015));
}, { passive: false });
llenc.addEventListener('dblclick', encaixarTot);

$('btn-encaixar').addEventListener('click', encaixarTot);
$('btn-engranament').addEventListener('click', encaixarEngranament);
$('btn-animar').addEventListener('click', () => {
  animant = !animant;
  darrerT = 0;
  $('btn-animar').textContent = animant ? '⏸' : '▶';
  $('control-velocitat').hidden = !animant;
  dibuixar();
});

// ---------------------------------------------------------------- velocitat de l'animació
// lliscador logarítmic: log2 del factor, de ×0,05 a ×2
const velocitat = () => 2 ** Number($('velocitat').value);
function mostrarVelocitat() {
  $('velocitat-valor').textContent = `×${fmt(2).format(velocitat())}`;
}
$('velocitat').value = String(Number.isFinite(dades.velocitatLog) ? dades.velocitatLog : PER_DEFECTE.velocitatLog);
mostrarVelocitat();
$('velocitat').addEventListener('input', () => {
  mostrarVelocitat();
  dades.velocitatLog = Number($('velocitat').value);
  desar();
});
$('btn-velocitat-1').addEventListener('click', () => {
  $('velocitat').value = '0';
  $('velocitat').dispatchEvent(new Event('input'));
});
$('btn-generacio').addEventListener('click', () => {
  mode = mode === 'generacio' ? 'engranament' : 'generacio';
  animGeneracio.progres = 0;
  animGeneracio.pausa = 0;
  const actiu = mode === 'generacio';
  $('btn-generacio').setAttribute('aria-pressed', String(actiu));
  $('btn-engranament').title = actiu ? 'Ampliar el buit tallat' : "Ampliar la zona d'engranament";
  $('selector-generacio').hidden = !actiu;
  mostrarEstatParella();
  encaixarTot();
});

// selector de la roda a generar (visible només a la vista de generació)
for (const boto of document.querySelectorAll('#selector-generacio button')) {
  boto.addEventListener('click', () => {
    const rAnterior = generacions ? generacions[rodaGeneracio].r : 0;
    rodaGeneracio = Number(boto.dataset.roda);
    for (const b of document.querySelectorAll('#selector-generacio button')) {
      b.setAttribute('aria-pressed', String(b === boto));
    }
    animGeneracio.progres = 0;
    animGeneracio.pausa = 0;
    mostrarEstatParella();
    if (vistaAutomatica || !generacions) {
      encaixarTot();
    } else {
      // mateix zoom; la zona de tall (dalt de la línia de rodolament, Y = r) queda al mateix lloc
      vista.oy += vista.s * (generacions[rodaGeneracio].r - rAnterior);
      dibuixar();
    }
  });
}

// ---------------------------------------------------------------- PDF
$('btn-pdf').addEventListener('click', async () => {
  if (!parella || errorEntrades) return;
  const boto = $('btn-pdf');
  boto.disabled = true;
  mostrarEstat('Generant el PDF…');
  try {
    const { z1, z2, m } = parella.entrada;
    await crearPdf({
      parella,
      theta,
      capes,
      // el paper és blanc: sempre els colors del tema clar (amb els canvis de l'usuari)
      colors: { ...colorsTema(config, 'clar'), linia: '#1a9a5b', contacte: '#d11a6a' },
      taules: {
        entrades: filesEntrades(),
        avisos: parella.avisos,
        resultatsParella: filesResultatsParella(),
        resultatsRodes: filesResultatsRodes(),
        fabricacio: filesFabricacio(),
      },
      nomFitxer: `gearcalc-z${z1}-z${z2}-m${String(m).replace('.', ',')}.pdf`,
      url: urlAplicacio(),
    });
    mostrarEstatParella();
  } catch (err) {
    mostrarEstat(`PDF: ${err.message || err}`, true);
  } finally {
    boto.disabled = errorEntrades;
  }
});

let midaAnterior = { w: llenc.clientWidth, h: llenc.clientHeight };
window.addEventListener('resize', () => {
  // mantenir el centre de la vista
  const w = llenc.clientWidth;
  const h = llenc.clientHeight;
  vista.ox += (w - midaAnterior.w) / 2;
  vista.oy += (h - midaAnterior.h) / 2;
  midaAnterior = { w, h };
  dibuixar();
});

aplicarTema();
recalcular({ encaixar: true, equilibrar: true });
// el llenç i els gràfics no es repinten sols quan es carrega la lletra
document.fonts.load(`12px ${LLETRA}`).then(aplicarTema).catch(() => { /* es queda la lletra del sistema */ });

// ---------------------------------------------------------------- PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* sense funcionament fora de línia */ });
  });
}
