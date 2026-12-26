/** Contrôle du panier, sans réseau. */
export type Releve = Map<string, { quantite: number; nom: string }>;

export interface PanierApi {
  id: string;
  items?: { product?: { id?: string | number; labels?: { productLabel?: string; brandLabel?: string } }; quantity?: number }[];
}

export class PanierIllisible extends Error {}

export function releve(panier: PanierApi): Releve {
  if (!Array.isArray(panier?.items)) throw new PanierIllisible("le panier ne contient pas de liste d'articles");
  const lignes: Releve = new Map();
  for (const { product, quantity } of panier.items) {
    if (!product?.id || typeof quantity !== 'number') throw new PanierIllisible('une ligne du panier est illisible');
    const id = String(product.id);
    const nom = [product.labels?.productLabel, product.labels?.brandLabel].filter(Boolean).join(' - ') || id;
    lignes.set(id, { quantite: (lignes.get(id)?.quantite ?? 0) + quantity, nom });
  }
  return lignes;
}

export interface Perte {
  id: string;
  nom: string;
  avant: number;
  apres: number;
}

/** Articles présents avant qui ont disparu ou dont la quantité a baissé. */
export function pertes(avant: Releve, apres: Releve): Perte[] {
  return [...avant]
    .map(([id, { quantite, nom }]) => ({ id, nom, avant: quantite, apres: apres.get(id)?.quantite ?? 0 }))
    .filter((l) => l.apres < l.avant);
}
