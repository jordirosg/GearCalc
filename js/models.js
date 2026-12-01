// Models de motocicleta (models.json): lectura i validació.
import { capacitatValid } from './configuracio.js';

const positiu = (v) => Number.isFinite(v) && v > 0;
const dents = (v) => Number.isInteger(v) && v >= 5; // com a Dades

/**
 * Models del fitxer, en el mateix ordre: [{ nom, a, pot, t, rp, marxes: [{ z1, z2, m, tpc }] }], amb les marxes
 * ordenades des de la primera. pot (kW) i t (N·m), del motor, rp (reducció primària) i tpc (% d'ús de la marxa)
 * són opcionals. La resta de camps no es fan servir. Si hi ha cap error, diu a quin model i marxa és.
 */
export function llegirModels(text) {
  let models;
  try {
    models = JSON.parse(text);
  } catch (err) {
    throw new Error(`el fitxer no és un JSON vàlid (${err.message}).`);
  }
  if (!Array.isArray(models) || !models.length) throw new Error('el fitxer no té cap model.');
  models.forEach((model, i) => {
    const nom = model?.nom;
    if (typeof nom !== 'string' || !nom.trim()) throw new Error(`falta el nom del model número ${i + 1}.`);
    if (!positiu(model.a)) throw new Error(`${nom}: la distància entre centres (a) no és vàlida.`);
    for (const [k, text] of [['pot', 'la potència'], ['t', 'el parell']]) {
      if (model[k] !== undefined && !positiu(model[k])) throw new Error(`${nom}: ${text} (${k}) ha de ser més gran que 0.`);
    }
    if (model.rp !== undefined && !(Number.isFinite(model.rp) && model.rp > 1)) {
      throw new Error(`${nom}: la reducció primària (rp) ha de ser més gran que 1.`);
    }
    if (!Array.isArray(model.marxes) || !model.marxes.length) throw new Error(`${nom}: no té cap marxa.`);
    model.marxes.forEach((g, k) => {
      if (!dents(g?.z1) || !dents(g.z2) || !positiu(g.m)) throw new Error(`${nom}, ${k + 1}a marxa: z1, z2 o m no són vàlids.`);
      if (g.tpc !== undefined && !capacitatValid('us', g.tpc)) {
        throw new Error(`${nom}, ${k + 1}a marxa: tpc (% d'ús) ha de ser més gran que 0 i com a màxim 100.`);
      }
    });
  });
  return models;
}

/**
 * Parell T1 (N·m, 2 decimals) i velocitat n1 (rpm, sense decimals) a l'eix del pinyó, després de la reducció
 * primària i sense pèrdues: T1 = t · rp i n1 = 9550 · pot / (t · rp). Si falta pot, t o rp, retorna null.
 */
export function parellVelocitatPinyo({ pot, t, rp }) {
  if ([pot, t, rp].includes(undefined)) return null;
  return { T1: Math.round(t * rp * 100) / 100, n1: Math.round((9550 * pot) / (t * rp)) };
}
