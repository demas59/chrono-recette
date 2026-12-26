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
