export type Unite = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'piece' | 'cc' | 'cs';

export interface LigneIngredient {
  nom: string;
  quantite: number | null;
  unite: Unite | null;
}

export interface ResumeRecette {
  id: number;
  nom: string;
  portions: number;
  photo: string | null;
}

export interface Recette {
  id: number;
  nom: string;
  portions: number;
  revision: number;
  /** Page d'origine d'une recette importée. */
  source: string | null;
  ingredients: (LigneIngredient & { dePlacard: boolean })[];
  etapes: string[];
  photos: string[];
}

export interface RecetteImportee {
  nom: string;
  portions: number;
  /** Rendement d'origine quand il n'est pas en personnes : « 15 crêpes ». */
  rendement: string | null;
  ingredients: LigneIngredient[];
  etapes: string[];
  source: string;
  dejaImportee: number | null;
  /** JPEG en base64. */
  photo: string | null;
}

export interface Ingredient {
  id: number;
  nom: string;
  dePlacard: boolean;
  nbRecettes: number;
}

export interface RecetteAuMenu {
  id: number;
  nom: string;
  photo: string | null;
  portions: number;
  portionsRecette: number;
}

export type UniteBase = 'g' | 'ml' | 'piece';

export interface Produit {
  id: string;
  nom: string;
  marque: string | null;
  conditionnement: string | null;
  unite: UniteBase | null;
  contenu: number;
  prix: number | null;
  image: string | null;
}

export type ProduitTrouve = Produit & { stock: number };

export interface LigneCourses {
  ingredientId: number;
  nom: string;
  dePlacard: boolean;
  coche: boolean;
  besoin: { g: number; ml: number; pieces: number };
  poidsPiece: number | null;
  nombreManuel: number | null;
  produit: Produit | null;
  calcul: { nombre?: number; surplus?: number | null; unite?: UniteBase | null; approximatif?: boolean; manque?: 'poids' | 'nombre' } | null;
}

export interface ListeCourses {
  creeeLe: string | null;
  envoyeeLe: string | null;
  menuModifie: boolean;
  lignes: LigneCourses[];
}

export interface Reglages {
  magasin: { id: string; nom: string } | null;
  modifiable: boolean;
}

export interface Preparation {
  empreinte: string;
  envoyeeLe: string | null;
  produitsAuPanier: number;
  articles: { produitId: string; nom: string; nombre: number; image: string | null; prix: number | null; stock: number; dejaPresent: number }[];
  aCompleter: string[];
}

export interface Rapport {
  etat: 'encours' | 'termine';
  fait: number;
  total: number;
  verifie: boolean;
  message: string | null;
  lignes: { produitId: string; nom: string; demande: number; ajoute: number | null; raison: string | null }[];
  pertes: { id: string; nom: string; avant: number; apres: number }[];
}

export interface SessionChronodrive {
  expire: string | null;
  partage: boolean;
  personnel: boolean;
  configuration: boolean;
  refus: string | null;
}
