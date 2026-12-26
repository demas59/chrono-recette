import type { UNITES } from '../recettes/schema.js';

type Unite = (typeof UNITES)[number];

export interface LigneImportee {
  nom: string;
  quantite: number | null;
  unite: Unite | null;
}

const FRACTIONS: Record<string, string> = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' };
const NOMBRE = String.raw`\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?|\d+\s+\d+\s*/\s*\d+`;
const QUANTITE = new RegExp(String.raw`^(\d+\s+\d+\s*/\s*\d+|${NOMBRE})(?:\s*(?:à|-|ou)\s*(${NOMBRE}))?(?![\d%])\s*`, 'i');

/** [motif, unité, facteur]. Le motif doit être suivi d'un espace, d'une apostrophe ou de la fin. */
const MESURES: [string, Unite, number][] = [
  [String.raw`kg|kilos?|kilogrammes?`, 'kg', 1],
  [String.raw`g|gr|grammes?`, 'g', 1],
  [String.raw`ml|millilitres?`, 'ml', 1],
  [String.raw`cl|centilitres?`, 'cl', 1],
  [String.raw`dl|décilitres?`, 'cl', 10],
  [String.raw`l|litres?`, 'l', 1],
  [String.raw`(?:cuill?[èe]res?|cuill?\.?|c\.?)\s*(?:à|a)\s*\.?\s*(?:soupe|s\.?)|cs|càs|cas`, 'cs', 1],
  [String.raw`(?:cuill?[èe]res?|cuill?\.?|c\.?)\s*(?:à|a)\s*\.?\s*(?:caf[ée]|c\.?)|cc|càc|cac`, 'cc', 1],
];

function nombre(texte: string): number {
  const morceaux = texte.trim().replace(',', '.').split(/\s+(?=\d+\s*\/)/);
  return morceaux.reduce((total, morceau) => {
    const [haut, bas] = morceau.split('/').map(Number);
    return total + (bas === undefined ? haut : haut / bas);
  }, 0);
}

/** « 250 g de farine » → 250, g, Farine. Ce qui n'est pas compris reste dans le nom, à relire. */
export function lireIngredient(texte: string): LigneImportee | null {
  let reste = texte
    .replace(/\s+/g, ' ')
    .replace(/(\d)?\s*([½¼¾⅓⅔])/g, (_, entier: string | undefined, f: string) => `${entier ? `${entier} ` : ''}${FRACTIONS[f]} `)
    .trim();

  // Une pincée ne s'achète pas : on garde l'ingrédient, « à votre goût ».
  const pincee = /^(?:\d+\s+|une?\s+|quelques\s+)?(?:petites?\s+|grosses?\s+)?pinc[ée]es?\s+(?:de\s+|d['’]\s*)/i.exec(reste);
  if (pincee) return ligne(reste.slice(pincee[0].length), null, null);

  const trouve = QUANTITE.exec(reste);
  if (!trouve) return ligne(reste, null, null);
  // « 2 à 3 » : la plus grande, pour ne pas en manquer.
  const quantite = Math.max(...[trouve[1], trouve[2]].filter(Boolean).map(nombre));
  reste = reste.slice(trouve[0].length);
  const valide = Number.isFinite(quantite) && quantite > 0 && quantite <= 10_000;

  for (const [motif, unite, facteur] of MESURES) {
    const mesure = new RegExp(String.raw`^(?:${motif})(?=\s|$)\s*(?:(?:rases?|bomb[ée]es?|pleines?)\s+)?`, 'i').exec(reste);
    if (!mesure) continue;
    const nom = reste.slice(mesure[0].length).replace(/^(?:de\s+la\s+|de\s+l['’]\s*|du\s+|des\s+|de\s+|d['’]\s*)/i, '');
    return valide ? ligne(nom, quantite * facteur, unite) : ligne(nom, null, null);
  }
  return valide ? ligne(reste, quantite, 'piece') : ligne(reste, null, null);
}

function ligne(brut: string, quantite: number | null, unite: Unite | null): LigneImportee | null {
  const nom = brut.trim().slice(0, 80).trim();
  if (!/[\p{L}\p{N}]/u.test(nom)) return null;
  return {
    nom: nom[0].toUpperCase() + nom.slice(1),
    quantite: quantite === null ? null : Math.round(quantite * 1000) / 1000 || 0.001,
    unite,
  };
}
