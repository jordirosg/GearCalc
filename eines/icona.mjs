// Genera les icones SVG amb perfils reals tallats per la cremallera (node eines/icona.mjs [any|maskable]).
// Els PNG es fan amb: rsvg-convert -w 512 icones/icona-app.svg -o icones/icona-512.png (i 192, 180).
import { calcularParella, contornRoda, anglesParella } from '../js/geometry.js';
import { writeFileSync } from 'node:fs';

const [, , mode = 'any'] = process.argv;
const z1 = 10, z2 = 18, m = 1;
const a0 = m * (z1 + z2) / 2;
const p = calcularParella({ z1, z2, m, a: a0 + 0.35, relacio: 1, joc: 0 });
const [angle1, angle2] = anglesParella(p, 0.12);
const a = p.entrada.a;
const S = 512;
// marc: pinyó a dalt, roda a baix (com l'aplicació); la roda pot sortir del quadre
const yDalt = a / 2 + p.rodes[0].da / 2;
const yBaix = -a / 2 - p.rodes[1].da / 2;
// maskable: tot dins la zona segura (cercle del 80 %); any: quadre arrodonit amb marge
const escala = (mode === 'maskable' ? 0.74 : 0.84) * S / (yDalt - yBaix);
const cy = S / 2 + escala * (yDalt + yBaix) / 2;
const camí = (rw, y0, ang) => {
  const xy = contornRoda(rw.flanc, rw.z, { nCap: 4, nFons: 4 });
  const c = Math.cos(ang), s = Math.sin(ang);
  let d = '';
  let previ = null;
  for (let i = 0; i < xy.length; i += 2) {
    const x = xy[i] * c - xy[i + 1] * s, y = y0 + xy[i] * s + xy[i + 1] * c;
    const X = S / 2 + escala * x, Y = cy - escala * y;
    if (previ && Math.hypot(X - previ[0], Y - previ[1]) < 2.5) continue; // prou detall per a una icona
    previ = [X, Y];
    d += `${d ? 'L' : 'M'}${X.toFixed(1)} ${Y.toFixed(1)}`;
  }
  const rf = 1.6;
  const X = S / 2, Y = cy - escala * y0, R = escala * rf;
  return d + `Z M${X + R} ${Y} A${R} ${R} 0 1 0 ${X - R} ${Y} A${R} ${R} 0 1 0 ${X + R} ${Y}Z`;
};
const fons = mode === 'maskable'
  ? `<rect width="${S}" height="${S}" fill="#14161a"/>`
  : `<rect width="${S}" height="${S}" rx="112" fill="#14161a"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
${fons}
<g stroke-width="${mode === "maskable" ? 9 : 10}" stroke-linejoin="round" fill-rule="evenodd">
<path d="${camí(p.rodes[1], -a / 2, angle2)}" fill="#ff9a5c" fill-opacity="0.3" stroke="#ff9a5c"/>
<path d="${camí(p.rodes[0], a / 2, angle1)}" fill="#6ea2ff" fill-opacity="0.34" stroke="#6ea2ff"/>
</g>
</svg>
`;
writeFileSync(new URL(`../icones/icona-${mode === 'maskable' ? 'maskable' : 'app'}.svg`, import.meta.url), svg);
