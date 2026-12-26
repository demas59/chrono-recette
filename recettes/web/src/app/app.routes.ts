import { Routes } from '@angular/router';
import { ChoixProduit } from './courses/choix-produit';
import { Courses } from './courses/courses';
import { Envoi } from './courses/envoi';
import { Menu } from './courses/menu';
import { ListeIngredients } from './ingredients/liste-ingredients';
import { DetailRecette } from './recettes/detail-recette';
import { FormulaireRecette } from './recettes/formulaire-recette';
import { ListeRecettes } from './recettes/liste-recettes';
import { PageReglages } from './reglages/reglages';

const quitterFormulaire = (page: FormulaireRecette) => page.peutQuitter();

export const routes: Routes = [
  { path: 'recettes', component: ListeRecettes, title: 'Recettes' },
  { path: 'recettes/nouvelle', component: FormulaireRecette, canDeactivate: [quitterFormulaire], title: 'Nouvelle recette' },
  { path: 'recettes/:id', component: DetailRecette, title: 'Recette' },
  { path: 'recettes/:id/modifier', component: FormulaireRecette, canDeactivate: [quitterFormulaire], title: 'Modifier la recette' },
  { path: 'menu', component: Menu, title: 'Menu' },
  { path: 'courses', component: Courses, title: 'Courses' },
  { path: 'courses/envoi', component: Envoi, title: 'Envoi au panier' },
  { path: 'courses/produit/:id', component: ChoixProduit, title: 'Choisir un produit' },
  { path: 'reglages', component: PageReglages, title: 'Réglages' },
  { path: 'ingredients', component: ListeIngredients, title: 'Ingrédients' },
  { path: '**', redirectTo: 'recettes' },
];
