import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BaseService } from '../base/base.service.js';
import { cleIngredient } from './cle.js';

export interface Ingredient {
  id: number;
  nom: string;
  dePlacard: boolean;
  nbRecettes: number;
}

@Injectable()
export class IngredientsService {
  constructor(private readonly base: BaseService) {}

  lister(): Ingredient[] {
    return this.base.db
      .prepare(
        `SELECT i.id, i.nom, i.de_placard, COUNT(DISTINCT ri.recette_id) AS nb
         FROM ingredient i LEFT JOIN recette_ingredient ri ON ri.ingredient_id = i.id
         GROUP BY i.id`,
      )
      .all()
      .map((l) => ({ id: Number(l.id), nom: String(l.nom), dePlacard: l.de_placard === 1, nbRecettes: Number(l.nb) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }

  /** Identifiant de l'ingrédient portant ce nom, créé au besoin. */
  trouverOuCreer(nom: string): number {
    const cle = cleIngredient(nom);
    const connu = this.base.db.prepare('SELECT id FROM ingredient WHERE cle = ?').get(cle);
    if (connu) return Number(connu.id);
    return Number(this.base.db.prepare('INSERT INTO ingredient (nom, cle) VALUES (?, ?)').run(nom, cle).lastInsertRowid);
  }

  modifier(id: number, { nom, dePlacard, poidsPiece }: { nom?: string; dePlacard?: boolean; poidsPiece?: number | null }) {
    this.base.transaction(() => {
      this.exiger(id);
      if (nom !== undefined) {
        const cle = cleIngredient(nom);
        const autre = this.base.db.prepare('SELECT nom FROM ingredient WHERE cle = ? AND id <> ?').get(cle, id);
        if (autre) throw new ConflictException(`« ${String(autre.nom)} » existe déjà.`);
        this.base.db.prepare('UPDATE ingredient SET nom = ?, cle = ? WHERE id = ?').run(nom, cle, id);
      }
      if (poidsPiece !== undefined) {
        this.base.db.prepare('UPDATE ingredient SET poids_piece = ? WHERE id = ?').run(poidsPiece, id);
      }
      if (dePlacard !== undefined) {
        this.base.db.prepare('UPDATE ingredient SET de_placard = ? WHERE id = ?').run(dePlacard ? 1 : 0, id);
      }
    });
  }

  supprimer(id: number) {
    this.base.transaction(() => {
      this.exiger(id);
      if (this.base.db.prepare('SELECT 1 FROM recette_ingredient WHERE ingredient_id = ? LIMIT 1').get(id)) {
        throw new ConflictException('Cet ingrédient est utilisé dans une recette.');
      }
      if (this.base.db.prepare('SELECT 1 FROM course WHERE ingredient_id = ?').get(id)) {
        throw new ConflictException('Cet ingrédient est dans la liste de courses.');
      }
      this.base.db.prepare('DELETE FROM ingredient WHERE id = ?').run(id);
    });
  }

  private exiger(id: number) {
    if (!this.base.db.prepare('SELECT 1 FROM ingredient WHERE id = ?').get(id)) {
      throw new NotFoundException("Cet ingrédient n'existe plus.");
    }
  }
}
