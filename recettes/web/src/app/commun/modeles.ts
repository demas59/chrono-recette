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
  ingredients: (LigneIngredient & { dePlacard: boolean })[];
  etapes: string[];
  photos: string[];
}

export interface Ingredient {
  id: number;
  nom: string;
  dePlacard: boolean;
  nbRecettes: number;
}
