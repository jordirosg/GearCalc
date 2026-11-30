// Models de motocicleta (models.csv): lectura del fitxer i de les marxes de cada model.

/**
 * Files i camps d'un CSV. El separador és ; si surt a la primera línia i, si no, la coma.
 * Un camp entre cometes pot contenir separadors, cometes ("") i salts de línia.
 */
export function llegirCsv(text) {
  const files = [[]];
  const separador = text.split('\n', 1)[0].includes(';') ? ';' : ',';
  const camp = new RegExp(`("(?:[^"]|"")*"|[^"${separador}\\r\\n]*)(${separador}|\\r?\\n|$)`, 'y');
  while (camp.lastIndex < text.length) {
    const trobat = camp.exec(text);
    if (!trobat) throw new Error('El fitxer de models no és un CSV vàlid.');
    const [, valor, final] = trobat;
    files.at(-1).push((valor.startsWith('"') ? valor.slice(1, -1).replace(/""/g, '"') : valor).trim());
    if (final !== separador && final !== '') files.push([]);
  }
  return files.filter((f) => f.some((v) => v !== ''));
}

/** Número positiu amb coma o punt decimal; null si és buit o no és vàlid. */
function numero(text = '') {
  const v = Number(text.replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Models del CSV, en el mateix ordre: [{ nom, a, marxes: [{ marxa, z1, z2, m, mDeduit, completa }] }].
 * Columnes: ref (nom), center (a) i, per a cada marxa n, gear{n}_pinion, gear{n}_wheel i, a continuació, el mòdul.
 * Si falta el mòdul d'una marxa i totes les altres del model tenen el mateix, es fa servir aquest (mDeduit).
 * Una marxa sense z1 ni z2 no existeix; si li falta alguna altra dada, completa = false.
 */
export function llegirModels(text) {
  const [capcalera = [], ...files] = llegirCsv(text);
  const columna = (nom) => capcalera.indexOf(nom);
  const cNom = columna('ref');
  const cA = columna('center');
  const columnes = [];
  for (let n = 1; columna(`gear${n}_pinion`) >= 0; n++) {
    columnes.push([columna(`gear${n}_pinion`), columna(`gear${n}_wheel`)]);
  }
  if (cNom < 0 || cA < 0 || !columnes.length
    || columnes.some(([, c2]) => c2 < 0 || capcalera[c2 + 1] !== 'module')) {
    throw new Error('El fitxer de models no té les columnes esperades.');
  }

  return files.map((fila) => {
    const a = numero(fila[cA]);
    const marxes = columnes
      .map(([c1, c2], i) => ({ marxa: i + 1, z1: numero(fila[c1]), z2: numero(fila[c2]), textM: fila[c2 + 1] ?? '' }))
      .filter(({ z1, z2 }) => z1 !== null || z2 !== null);
    const moduls = new Set(marxes.filter((g) => g.textM !== '').map((g) => numero(g.textM)));
    const comu = moduls.size === 1 ? [...moduls][0] : null;
    return {
      nom: fila[cNom],
      a,
      marxes: marxes.map(({ marxa, z1, z2, textM }) => {
        const m = textM === '' ? comu : numero(textM);
        return {
          marxa,
          z1,
          z2,
          m,
          mDeduit: textM === '' && m !== null,
          completa: a !== null && m !== null && Number.isInteger(z1) && Number.isInteger(z2),
        };
      }),
    };
  }).filter(({ nom, marxes }) => nom && marxes.length);
}
