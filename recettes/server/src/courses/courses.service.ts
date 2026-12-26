import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BaseService } from '../base/base.service.js';
import type { Produit } from '../chronodrive/produit.js';
import { ajouterAuBesoin, type Besoin, calculer, type UniteBase } from './conditionnement.js';

@Injectable()
export class CoursesService {
  constructor(private readonly base: BaseService) {}

  lireMenu() {
    return this.base.db
      .prepare(
        `SELECT r.id, r.nom, r.portions AS portions_recette, m.portions,
                (SELECT p.id FROM photo p WHERE p.recette_id = r.id ORDER BY p.position LIMIT 1) AS photo
         FROM menu m JOIN recette r ON r.id = m.recette_id`,
      )
      .all()
      .map((l) => ({
        id: Number(l.id),
        nom: String(l.nom),
        photo: l.photo as string | null,
        portions: Number(l.portions),
        portionsRecette: Number(l.portions_recette),
      }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }

  mettreAuMenu(recetteId: number, portions: number) {
    if (!this.base.db.prepare('SELECT 1 FROM recette WHERE id = ?').get(recetteId)) {
      throw new NotFoundException("Cette recette n'existe plus.");
    }
    this.base.db
      .prepare('INSERT INTO menu (recette_id, portions) VALUES (?, ?) ON CONFLICT (recette_id) DO UPDATE SET portions = excluded.portions')
      .run(recetteId, portions);
  }

  retirerDuMenu(recetteId: number) {
    this.base.db.prepare('DELETE FROM menu WHERE recette_id = ?').run(recetteId);
  }

  viderMenu() {
    this.base.db.prepare('DELETE FROM menu').run();
  }

  /** Besoins du menu additionnés par ingrédient. */
  private besoins() {
    const parIngredient = new Map<number, Besoin>();
    const lignes = this.base.db
      .prepare(
        `SELECT ri.ingredient_id AS id, ri.unite, ri.quantite * m.portions / r.portions AS quantite
         FROM menu m JOIN recette r ON r.id = m.recette_id JOIN recette_ingredient ri ON ri.recette_id = r.id
         ORDER BY ri.ingredient_id, r.id, ri.position`,
      )
      .all();
    for (const l of lignes) {
      const id = Number(l.id);
      const besoin = parIngredient.get(id) ?? { g: 0, ml: 0, pieces: 0 };
      if (l.quantite !== null) ajouterAuBesoin(besoin, Number(l.quantite), String(l.unite));
      parIngredient.set(id, besoin);
    }
    return [...parIngredient];
  }

  /** Valide le menu : remplace la liste de courses. */
  creerListe() {
    this.base.transaction(() => {
      const besoins = this.besoins();
      if (!besoins.length) throw new ConflictException('Le menu ne contient aucun ingrédient.');
      this.base.db.prepare('DELETE FROM course').run();
      const ligne = this.base.db.prepare(
        `INSERT INTO course (ingredient_id, g, ml, pieces, coche)
         SELECT id, ?, ?, ?, 1 - de_placard FROM ingredient WHERE id = ?`,
      );
      for (const [id, { g, ml, pieces }] of besoins) ligne.run(g, ml, pieces, id);
      this.base.ecrireReglage('listeCreeeLe', new Date().toISOString());
      this.base.ecrireReglage('listeEmpreinte', JSON.stringify(besoins));
      this.base.ecrireReglage('listeEnvoyeeLe', null);
    });
    return this.lireListe();
  }

  lireListe() {
    const lignes = this.base.db
      .prepare(
        `SELECT i.id AS ligne_id, i.nom AS ingredient, i.de_placard, i.poids_piece, c.g, c.ml, c.pieces, c.coche, c.nombre, a.*
         FROM course c JOIN ingredient i ON i.id = c.ingredient_id LEFT JOIN association a ON a.ingredient_id = i.id`,
      )
      .all()
      .map((l) => {
        const produit =
          l.produit_id === null
            ? null
            : {
                id: String(l.produit_id),
                nom: String(l.nom),
                marque: l.marque as string | null,
                conditionnement: l.conditionnement as string | null,
                unite: l.unite as UniteBase | null,
                contenu: Number(l.contenu),
                poids: l.poids as number | null,
                prix: l.prix as number | null,
                image: l.image as string | null,
              };
        const besoin: Besoin = { g: Number(l.g), ml: Number(l.ml), pieces: Number(l.pieces) };
        const poidsPiece = l.poids_piece as number | null;
        const nombreManuel = l.nombre as number | null;
        return {
          ingredientId: Number(l.ligne_id),
          nom: String(l.ingredient),
          dePlacard: l.de_placard === 1,
          coche: l.coche === 1,
          besoin,
          poidsPiece,
          nombreManuel,
          produit,
          calcul: produit && calculer(besoin, produit, poidsPiece, nombreManuel),
        };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    return {
      creeeLe: this.base.lireReglage('listeCreeeLe') ?? null,
      envoyeeLe: this.base.lireReglage('listeEnvoyeeLe') ?? null,
      /** Le menu ou une de ses recettes a changé depuis la validation. */
      menuModifie: lignes.length > 0 && this.base.lireReglage('listeEmpreinte') !== JSON.stringify(this.besoins()),
      lignes,
    };
  }

  modifierLigne(ingredientId: number, { coche, nombre }: { coche?: boolean; nombre?: number | null }) {
    this.base.transaction(() => {
      if (!this.base.db.prepare('SELECT 1 FROM course WHERE ingredient_id = ?').get(ingredientId)) {
        throw new NotFoundException("Cet ingrédient n'est plus dans la liste de courses.");
      }
      if (coche !== undefined) this.base.db.prepare('UPDATE course SET coche = ? WHERE ingredient_id = ?').run(coche ? 1 : 0, ingredientId);
      if (nombre !== undefined) this.base.db.prepare('UPDATE course SET nombre = ? WHERE ingredient_id = ?').run(nombre, ingredientId);
    });
  }

  associer(ingredientId: number, p: Produit) {
    this.base.transaction(() => {
      if (!this.base.db.prepare('SELECT 1 FROM ingredient WHERE id = ?').get(ingredientId)) {
        throw new NotFoundException("Cet ingrédient n'existe plus.");
      }
      this.base.db
        .prepare(
          `INSERT OR REPLACE INTO association (ingredient_id, produit_id, nom, marque, conditionnement, unite, contenu, poids, prix, image)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(ingredientId, p.id, p.nom, p.marque, p.conditionnement, p.unite, p.contenu, p.poids, p.prix, p.image);
      // Le nombre choisi valait pour l'ancien conditionnement.
      this.base.db.prepare('UPDATE course SET nombre = NULL WHERE ingredient_id = ?').run(ingredientId);
    });
  }

  dissocier(ingredientId: number) {
    this.base.db.prepare('DELETE FROM association WHERE ingredient_id = ?').run(ingredientId);
  }
}
