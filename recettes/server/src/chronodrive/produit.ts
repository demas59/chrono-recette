import type { UniteBase } from '../courses/conditionnement.js';

export interface Produit {
  id: string;
  nom: string;
  marque: string | null;
  /** Conditionnement tel qu'affiché par Chronodrive : « 250 g ». */
  conditionnement: string | null;
  unite: UniteBase | null;
  contenu: number;
  /** Grammes. */
  poids: number | null;
  prix: number | null;
  image: string | null;
  stock: number;
}

const UNITES: Record<string, [UniteBase, number]> = { kg: ['g', 1000], g: ['g', 1], l: ['ml', 1000], cl: ['ml', 10], ml: ['ml', 1], pièce: ['piece', 1] };

export interface ProduitApi {
  id?: string | number;
  isEligible?: boolean;
  remainingStock?: number;
  labels?: { productLabel?: string; brandLabel?: string; unitQuantityLabel?: string };
  packaging?: { unit?: string; unitMeasure?: number; weight?: number };
  prices?: { defaultPrice?: number };
  images?: { views?: string[]; thumbnails?: string[] };
}

export function lireProduit(p: ProduitApi): Produit | null {
  if (!p?.id || !p.labels?.productLabel) return null;
  const [unite, facteur] = UNITES[p.packaging?.unit?.toLowerCase() ?? ''] ?? [null, 1];
  const mesure = p.packaging?.unitMeasure ?? 0;
  // La recherche ne donne que des vignettes, la fiche les deux.
  const image = p.images?.views?.[0] ?? p.images?.thumbnails?.[0];
  return {
    id: String(p.id),
    nom: p.labels.productLabel,
    marque: p.labels.brandLabel ?? null,
    conditionnement: p.labels.unitQuantityLabel ?? null,
    unite: mesure > 0 ? unite : null,
    contenu: Math.round(mesure * facteur * 1000) / 1000,
    poids: p.packaging?.weight ? Math.round(p.packaging.weight * 1000) : null,
    prix: p.prices?.defaultPrice ?? null,
    image: image && /^img\/[\w/.-]+$/.test(image) ? `https://static1.chronodrive.com/${image}` : null,
    stock: p.isEligible ? Math.max(0, Math.floor(p.remainingStock ?? 0)) : 0,
  };
}
