// Capacitat de càrrega de la parella (ISO 6336, mètode simplificat, dentat recte).
// Funcions pures: sense accés al DOM. Longituds en mm, tensions en MPa, velocitats en rpm.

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
