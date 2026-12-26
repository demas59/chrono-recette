import { Routes } from '@angular/router';
import { ListeIngredients } from './ingredients/liste-ingredients';
import { DetailRecette } from './recettes/detail-recette';
import { FormulaireRecette } from './recettes/formulaire-recette';
import { ListeRecettes } from './recettes/liste-recettes';

const quitterFormulaire = (page: FormulaireRecette) => page.peutQuitter();

export const routes: Routes = [
  { path: 'recettes', component: ListeRecettes, title: 'Recettes' },
  { path: 'recettes/nouvelle', component: FormulaireRecette, canDeactivate: [quitterFormulaire], title: 'Nouvelle recette' },
  { path: 'recettes/:id', component: DetailRecette, title: 'Recette' },
  { path: 'recettes/:id/modifier', component: FormulaireRecette, canDeactivate: [quitterFormulaire], title: 'Modifier la recette' },
  { path: 'ingredients', component: ListeIngredients, title: 'Ingrédients' },
  { path: '**', redirectTo: 'recettes' },
];
