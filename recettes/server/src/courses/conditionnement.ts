/** Unités de base : tout est ramené en grammes, millilitres ou pièces. */
export type UniteBase = 'g' | 'ml' | 'piece';

export interface Besoin {
  g: number;
  ml: number;
  pieces: number;
}

const BASES: Record<string, [keyof Besoin, number]> = {
  g: ['g', 1],
  kg: ['g', 1000],
  ml: ['ml', 1],
  cl: ['ml', 10],
  l: ['ml', 1000],
  cc: ['ml', 5],
  cs: ['ml', 15],
  piece: ['pieces', 1],
};

export function ajouterAuBesoin(besoin: Besoin, quantite: number, unite: string) {
  const [base, facteur] = BASES[unite];
  besoin[base] += quantite * facteur;
}

export interface Conditionnement {
  /** null : unité inconnue, le foyer indique lui-même le nombre. */
  unite: UniteBase | null;
  /** Contenu d'un exemplaire, dans cette unité. */
  contenu: number;
  /** Poids d'un exemplaire en grammes, s'il est connu. */
  poids: number | null;
}

export type Calcul =
  | { nombre: number; surplus: number | null; unite: UniteBase | null; approximatif: boolean }
  | { manque: 'poids' | 'nombre' };

export const NOMBRE_MAX = 99;

/** Nombre d'exemplaires à acheter, arrondi au-dessus. `poidsPiece` : poids moyen d'une pièce, en grammes. */
export function calculer({ g, ml, pieces }: Besoin, produit: Conditionnement, poidsPiece: number | null, manuel: number | null): Calcul {
  const { unite, contenu } = produit;
  if (manuel !== null) return { nombre: manuel, surplus: null, unite, approximatif: false };
  if (!g && !ml && !pieces) return { nombre: 1, surplus: null, unite, approximatif: false };
  if (!unite || !(contenu > 0)) return { manque: 'nombre' };

  let total: number;
  let approximatif: boolean;
  if (unite === 'piece') {
    const poids = poidsPiece ?? (produit.poids ? produit.poids / contenu : null);
    if ((g || ml) && !poids) return { manque: 'poids' };
    total = pieces + (g || ml ? (g + ml) / poids! : 0);
    approximatif = g > 0 || ml > 0;
  } else {
    if (pieces && !poidsPiece) return { manque: 'poids' };
    // 1 ml pèse environ 1 g : suffisant pour choisir un nombre de paquets.
    total = g + ml + pieces * (poidsPiece ?? 0);
    approximatif = pieces > 0 || (unite === 'g' ? ml : g) > 0;
  }
  // La marge absorbe les erreurs d'arrondi : 0,1 + 0,2 kg tient dans un paquet de 300 g.
  const nombre = Math.max(1, Math.ceil(total / contenu - 1e-6));
  if (nombre > NOMBRE_MAX) return { manque: 'nombre' };
  return { nombre, surplus: Math.max(0, Math.round((nombre * contenu - total) * 100) / 100), unite, approximatif };
}
