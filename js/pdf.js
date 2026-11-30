// Exportació a PDF (A4): dibuix vectorial de la parella a escala normalitzada amb les
// Dades fabricació, i una segona pàgina amb les Dades i els Resultats.
// jsPDF i la font es carreguen només quan es demana el PDF.
import { nomPerfil, contornRoda, anglesParella, liniaAccio, contactesActius } from './geometry.js';

/** Escales normalitzades (ISO 5455), de més gran a més petita. */
export const ESCALES = Object.freeze([50, 20, 10, 5, 2, 1, 1 / 2, 1 / 5, 1 / 10, 1 / 20, 1 / 50, 1 / 100]);

/** Escala normalitzada més gran perquè un objecte (mm) càpiga en una àrea del paper (mm). */
export function escalaNormalitzada(amplada, alcada, ampladaPaper, alcadaPaper) {
  for (const e of ESCALES) if (amplada * e <= ampladaPaper && alcada * e <= alcadaPaper) return e;
  return ESCALES[ESCALES.length - 1];
}

export const textEscala = (e) => (e >= 1 ? `${Math.round(e)}:1` : `1:${Math.round(1 / e)}`);

/** '#rrggbb' o '#rrggbbaa' → { rgb: [r, g, b], alfa } */
export function colorPdf(hex) {
  const h = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return { rgb, alfa: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
}

let carregaJsPdf = null;
function carregarJsPdf() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  carregaJsPdf ??= new Promise((resol, rebutja) => {
    const sc = document.createElement('script');
    sc.src = new URL('./vendor/jspdf.umd.min.js', import.meta.url).href;
    sc.onload = () => resol(window.jspdf.jsPDF);
    sc.onerror = () => {
      carregaJsPdf = null;
      rebutja(new Error("No s'ha pogut carregar el generador de PDF."));
    };
    document.head.append(sc);
  });
  return carregaJsPdf;
}

const A4 = { w: 210, h: 297 };
const MARGE = 12;
const FILA = 5.2; // alçada de fila de taula (mm)
const GRIS = [93, 100, 112];
const VORA = [214, 217, 223];
const TEXT = [27, 30, 36];

/**
 * Crea i descarrega el PDF.
 * dades: {
 *   parella, theta, capes: { primitives, base, linia, contacte } (amb linia, el contacte sempre es veu),
 *   colors: { pinyo, pinyoFarciment, roda, rodaFarciment, eixos, linia, contacte } ('#rrggbb[aa]'),
 *   taules: { entrades, avisos, resultatsParella, resultatsRodes, fabricacio: { parella, rodes, nota } },
 *   nomFitxer, url
 * }
 */
export async function crearPdf(dades) {
  const [JsPDF, fonts] = await Promise.all([carregarJsPdf(), import('./vendor/dejavu-sans.js')]);
  const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  doc.addFileToVFS('DejaVuSans.ttf', fonts.DEJAVU_SANS);
  doc.addFont('DejaVuSans.ttf', 'DejaVu', 'normal');
  doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.DEJAVU_SANS_NEGRETA);
  doc.addFont('DejaVuSans-Bold.ttf', 'DejaVu', 'bold');
  doc.setProperties({ title: `GearCalc ${titol(dades.parella)}`, creator: 'GearCalc' });

  // ---- pàgina 1: dibuix + Dades fabricació
  capcalera(doc, dades);
  const f = dades.taules.fabricacio;
  const alcadaFab = 9 + FILA * Math.max(f.parella.length, f.rodes.length + 1) + (f.nota ? 8 : 0);
  const yFab = A4.h - MARGE - 6 - alcadaFab;
  dibuix(doc, dades, { x: MARGE, y: 27, w: A4.w - 2 * MARGE, h: yFab - 27 - 4 });
  titolSeccio(doc, 'Dades fabricació', MARGE, yFab + 4);
  const yT = yFab + 9;
  taula(doc, MARGE, yT, [52, 26], f.parella);
  let yFi = taula(doc, MARGE + 88, yT, [56, 21, 21], f.rodes, { cap: ['', 'Pinyó', 'Roda'], colorsCap: colorsCap(dades) });
  if (f.nota) nota(doc, f.nota, MARGE, Math.max(yFi, yT + FILA * f.parella.length) + 5, [198, 40, 40]);

  // ---- pàgina 2: Dades i Resultats
  doc.addPage();
  capcalera(doc, dades);
  let y = 30;
  titolSeccio(doc, 'Dades', MARGE, y);
  const yDades = y + 5;
  yFi = taula(doc, MARGE, yDades, [52, 26], dades.taules.entrades);
  // avisos a la dreta
  titolSeccio(doc, 'Avisos', MARGE + 88, y);
  let yA = yDades + 4;
  const avisos = dades.taules.avisos.length ? dades.taules.avisos : [{ nivell: 'ok', text: 'Sense avisos.' }];
  for (const a of avisos) {
    const color = a.nivell === 'error' ? [198, 40, 40] : a.nivell === 'avis' ? [178, 106, 0] : GRIS;
    yA = nota(doc, `• ${a.text}`, MARGE + 88, yA, color, 98) + 1.5;
  }
  y = Math.max(yFi, yA) + 8;
  titolSeccio(doc, 'Resultats', MARGE, y);
  y += 5;
  taula(doc, MARGE, y, [52, 26], dades.taules.resultatsParella);
  taula(doc, MARGE + 88, y, [56, 21, 21], dades.taules.resultatsRodes, { cap: ['', 'Pinyó', 'Roda'], colorsCap: colorsCap(dades) });

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont('DejaVu', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text(`GearCalc · ${dades.url}`, MARGE, A4.h - 7);
    doc.text(`${i} / ${n}`, A4.w - MARGE, A4.h - 7, { align: 'right' });
  }
  doc.save(dades.nomFitxer);
}

function titol(parella) {
  const { z1, z2, m } = parella.entrada;
  return `z${z1}-z${z2} m${String(m).replace('.', ',')}`;
}

function colorsCap(dades) {
  return [null, colorPdf(dades.colors.pinyo).rgb, colorPdf(dades.colors.roda).rgb];
}

function capcalera(doc, { parella }) {
  const { z1, z2, m, a, perfil, joc } = parella.entrada;
  const n = (v, d = 3) => v.toLocaleString('ca-ES', { minimumFractionDigits: 0, maximumFractionDigits: d });
  doc.setFont('DejaVu', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...TEXT);
  doc.text('GearCalc', MARGE, 15);
  doc.setFont('DejaVu', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text(new Date().toLocaleDateString('ca-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }), A4.w - MARGE, 15, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setTextColor(...TEXT);
  doc.text(
    `Parella z₁ = ${z1} / z₂ = ${z2} · m = ${n(m)} mm · a = ${n(a)} mm · perfil ${nomPerfil(perfil)} · j_n = ${n(joc)} mm`,
    MARGE, 21,
  );
  doc.setDrawColor(...VORA);
  doc.setLineWidth(0.2);
  doc.line(MARGE, 23.5, A4.w - MARGE, 23.5);
}

function titolSeccio(doc, text, x, y) {
  doc.setFont('DejaVu', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...TEXT);
  doc.text(text, x, y);
}

/** Text que salta de línia dins l'amplada. Retorna la y final. */
function nota(doc, text, x, y, color = GRIS, amplada = A4.w - 2 * MARGE) {
  doc.setFont('DejaVu', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...color);
  const linies = doc.splitTextToSize(text, amplada);
  doc.text(linies, x, y);
  return y + linies.length * 3.6;
}

/**
 * Taula: primera columna etiqueta (esquerra), la resta valors (dreta).
 * files: [[etiqueta, [valors...]], ...]. Retorna la y final.
 */
function taula(doc, x, y, amplades, files, { cap = null, colorsCap = [] } = {}) {
  const total = amplades.reduce((s, w) => s + w, 0);
  const fila = (celes, negreta, colors = []) => {
    doc.setFont('DejaVu', negreta ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    let xc = x;
    celes.forEach((t, i) => {
      doc.setTextColor(...(colors[i] || (i === 0 ? GRIS : TEXT)));
      if (i === 0) doc.text(String(t), xc + 0.5, y + FILA - 1.5);
      else doc.text(String(t), xc + amplades[i] - 0.5, y + FILA - 1.5, { align: 'right' });
      xc += amplades[i];
    });
    doc.setDrawColor(...VORA);
    doc.setLineWidth(0.15);
    doc.line(x, y + FILA, x + total, y + FILA);
    y += FILA;
  };
  if (cap) fila(cap, true, colorsCap);
  for (const [etiqueta, valors] of files) fila([etiqueta, ...valors], false);
  return y;
}

/** Dibuix vectorial de la parella, centrat i a escala normalitzada dins l'àrea. */
function dibuix(doc, { parella, theta, capes, colors }, area) {
  const [p, r] = parella.rodes;
  const a = parella.entrada.a;
  const ra = Math.max(p.da, r.da) / 2;
  const yDalt = a / 2 + p.da / 2;
  const yBaix = -a / 2 - r.da / 2;
  const marge = 6; // mm de paper al voltant
  const e = escalaNormalitzada(2 * ra, yDalt - yBaix, area.w - 2 * marge, area.h - 2 * marge - 5);
  const cx = area.x + area.w / 2;
  const cy = area.y + (area.h - 5) / 2 + (e * (yDalt + yBaix)) / 2;
  const P = (x, y) => [cx + e * x, cy - e * y]; // món (mm, Y amunt) → paper

  const [angle1, angle2] = anglesParella(parella, theta);
  roda(doc, p, [0, a / 2], angle1, colors.pinyo, colors.pinyoFarciment, P);
  roda(doc, r, [0, -a / 2], angle2, colors.roda, colors.rodaFarciment, P);

  const eixos = colorPdf(colors.eixos).rgb;
  doc.setDrawColor(...eixos);
  doc.setLineWidth(0.18);
  const cercle = (y0, rad, guions) => {
    doc.setLineDashPattern(guions, 0);
    const [x, y] = P(0, y0);
    doc.circle(x, y, e * rad, 'S');
  };
  if (capes.primitives) {
    cercle(a / 2, p.dw / 2, [5, 1.2, 0.8, 1.2]);
    cercle(-a / 2, r.dw / 2, [5, 1.2, 0.8, 1.2]);
  }
  if (capes.base) {
    cercle(a / 2, p.db / 2, [0.6, 1]);
    cercle(-a / 2, r.db / 2, [0.6, 1]);
  }
  // eixos: línia de centres i línies horitzontals pels centres
  doc.setLineDashPattern([6, 1.2, 1, 1.2], 0);
  const sobre = 3 / e;
  doc.line(...P(0, yDalt + sobre), ...P(0, yBaix - sobre));
  for (const [yc, rr] of [[a / 2, p.da / 2], [-a / 2, r.da / 2]]) doc.line(...P(-rr - sobre, yc), ...P(rr + sobre, yc));
  doc.setLineDashPattern([], 0);

  const la = liniaAccio(parella);
  if (capes.linia) {
    doc.setDrawColor(...colorPdf(colors.linia).rgb);
    doc.setLineWidth(0.15);
    doc.line(...P(...la.T1), ...P(...la.T2));
    doc.setLineWidth(0.35);
    doc.line(...P(...la.punt(parella.gA)), ...P(...la.punt(parella.gE)));
  }
  if (capes.contacte || capes.linia) {
    doc.setFillColor(...colorPdf(colors.contacte).rgb);
    for (const g of contactesActius(parella, theta)) {
      const [x, y] = P(...la.punt(g));
      doc.circle(x, y, 0.45, 'F');
    }
  }

  // etiquetes i escala
  doc.setFont('DejaVu', 'normal');
  doc.setFontSize(8);
  const etiqueta = (w, y0, nom, color) => {
    doc.setTextColor(...colorPdf(color).rgb);
    const [x, y] = P(w.da / 2 + sobre, y0);
    doc.text(`${nom} z = ${w.z}`, x + 1, y - 1.2);
  };
  etiqueta(p, a / 2, 'Pinyó', colors.pinyo);
  etiqueta(r, -a / 2, 'Roda', colors.roda);
  doc.setTextColor(...GRIS);
  doc.text(`Escala ${textEscala(e)} — per mesurar-hi, imprimiu a mida real (sense ajustar a la pàgina)`,
    area.x + area.w, area.y + area.h, { align: 'right' });
}

/** Contorn d'una roda girat i situat, amb el forat central; farciment translúcid i perfil. */
function roda(doc, rw, [x0, y0], angle, colorPerfil, colorFarciment, P) {
  const xy = contornRoda(rw.flanc, rw.z);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const pt = (x, y) => P(x0 + x * c - y * s, y0 + x * s + y * c);
  const rForat = Math.min(0.3 * (rw.df / 2), 4 * rw.m);
  const cami = () => {
    doc.moveTo(...pt(xy[0], xy[1]));
    for (let i = 2; i < xy.length; i += 2) doc.lineTo(...pt(xy[i], xy[i + 1]));
    doc.close();
    const n = 96;
    doc.moveTo(...pt(rForat, 0));
    for (let i = 1; i < n; i++) doc.lineTo(...pt(rForat * Math.cos((2 * Math.PI * i) / n), rForat * Math.sin((2 * Math.PI * i) / n)));
    doc.close();
  };
  const f = colorPdf(colorFarciment);
  doc.setFillColor(...f.rgb);
  doc.setGState(new doc.GState({ opacity: f.alfa }));
  cami();
  doc.fillEvenOdd();
  doc.setGState(new doc.GState({ opacity: 1 }));
  doc.setDrawColor(...colorPdf(colorPerfil).rgb);
  doc.setLineWidth(0.3);
  doc.setLineJoin('round');
  cami();
  doc.stroke();
}
