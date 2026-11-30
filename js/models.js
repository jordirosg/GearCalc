// Models de motocicleta (models.json): lectura i validació.

const positiu = (v) => Number.isFinite(v) && v > 0;
const dents = (v) => Number.isInteger(v) && v >= 5; // com a Dades

/**
 * Models del fitxer, en el mateix ordre: [{ nom, a, marxes: [{ z1, z2, m }] }], amb les marxes ordenades
 * des de la primera. La resta de camps no es fan servir. Si hi ha cap error, diu a quin model i marxa és.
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
    if (!Array.isArray(model.marxes) || !model.marxes.length) throw new Error(`${nom}: no té cap marxa.`);
    model.marxes.forEach((g, k) => {
      if (!dents(g?.z1) || !dents(g.z2) || !positiu(g.m)) throw new Error(`${nom}, ${k + 1}a marxa: z1, z2 o m no són vàlids.`);
    });
  });
  return models;
}
