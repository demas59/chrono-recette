import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BaseService } from '../base/base.service.js';
import { IngredientsService } from '../ingredients/ingredients.service.js';
import { PhotosService } from '../photos/photos.service.js';
import { type ContenuRecette, MAX_PHOTOS, type RecetteACreer, type RecetteAModifier } from './schema.js';

@Injectable()
export class RecettesService {
  constructor(
    private readonly base: BaseService,
    private readonly ingredients: IngredientsService,
    private readonly photos: PhotosService,
  ) {}

  lister() {
    return this.base.db
      .prepare(
        `SELECT id, nom, portions,
                (SELECT p.id FROM photo p WHERE p.recette_id = recette.id ORDER BY p.position LIMIT 1) AS photo
         FROM recette`,
      )
      .all()
      .map((l) => ({ id: Number(l.id), nom: String(l.nom), portions: Number(l.portions), photo: l.photo as string | null }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }

  lire(id: number) {
    const { db } = this.base;
    const recette = db.prepare('SELECT id, nom, portions, revision, source FROM recette WHERE id = ?').get(id);
    if (!recette) throw new NotFoundException("Cette recette n'existe plus.");
    return {
      id: Number(recette.id),
      nom: String(recette.nom),
      portions: Number(recette.portions),
      revision: Number(recette.revision),
      source: recette.source as string | null,
      ingredients: db
        .prepare(
          `SELECT i.nom, i.de_placard, ri.quantite, ri.unite
           FROM recette_ingredient ri JOIN ingredient i ON i.id = ri.ingredient_id
           WHERE ri.recette_id = ? ORDER BY ri.position`,
        )
        .all(id)
        .map((l) => ({
          nom: String(l.nom),
          quantite: l.quantite as number | null,
          unite: l.unite as string | null,
          dePlacard: l.de_placard === 1,
        })),
      etapes: db.prepare('SELECT texte FROM etape WHERE recette_id = ? ORDER BY position').all(id).map((l) => String(l.texte)),
      photos: this.idsPhotos(id),
    };
  }

  creer(recette: RecetteACreer) {
    const id = this.base.transaction(() => {
      const { lastInsertRowid } = this.base.db
        .prepare('INSERT INTO recette (nom, portions, source) VALUES (?, ?, ?)')
        .run(recette.nom, recette.portions, recette.source);
      this.ecrireContenu(Number(lastInsertRowid), recette);
      return Number(lastInsertRowid);
    });
    return this.lire(id);
  }

  async modifier(id: number, recette: RecetteAModifier) {
    const retirees = this.base.transaction(() => {
      const { changes } = this.base.db
        .prepare('UPDATE recette SET nom = ?, portions = ?, revision = revision + 1 WHERE id = ? AND revision = ?')
        .run(recette.nom, recette.portions, id, recette.revision);
      if (!changes) {
        this.lire(id); // 404 si elle a été supprimée.
        throw new ConflictException("Cette recette a été modifiée entre-temps. Rouvrez-la pour repartir de la dernière version.");
      }
      this.base.db.prepare('DELETE FROM recette_ingredient WHERE recette_id = ?').run(id);
      this.base.db.prepare('DELETE FROM etape WHERE recette_id = ?').run(id);
      this.ecrireContenu(id, recette);
      const enTrop = this.idsPhotos(id).filter((photo) => !recette.photos.includes(photo));
      for (const photo of enTrop) this.base.db.prepare('DELETE FROM photo WHERE id = ?').run(photo);
      return enTrop;
    });
    await this.photos.supprimer(retirees);
    return this.lire(id);
  }

  async supprimer(id: number) {
    const photos = this.base.transaction(() => {
      const ids = this.idsPhotos(id);
      if (!this.base.db.prepare('DELETE FROM recette WHERE id = ?').run(id).changes) {
        throw new NotFoundException("Cette recette n'existe plus.");
      }
      return ids;
    });
    await this.photos.supprimer(photos);
  }

  async ajouterPhoto(id: number, contenu: unknown) {
    this.lire(id);
    const photo = await this.photos.enregistrer(contenu);
    try {
      this.base.transaction(() => {
        // Relu ici : la recette a pu changer pendant l'écriture du fichier.
        if (this.lire(id).photos.length >= MAX_PHOTOS) throw new ConflictException(`${MAX_PHOTOS} photos au maximum par recette.`);
        this.base.db
          .prepare(
            `INSERT INTO photo (id, recette_id, position)
             VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM photo WHERE recette_id = ?))`,
          )
          .run(photo, id, id);
        this.base.db.prepare('UPDATE recette SET revision = revision + 1 WHERE id = ?').run(id);
      });
    } catch (erreur) {
      await this.photos.supprimer([photo]);
      throw erreur;
    }
    return this.lire(id);
  }

  private idsPhotos(id: number): string[] {
    return this.base.db.prepare('SELECT id FROM photo WHERE recette_id = ? ORDER BY position').all(id).map((l) => String(l.id));
  }

  private ecrireContenu(id: number, { ingredients, etapes }: ContenuRecette) {
    const ligne = this.base.db.prepare(
      'INSERT INTO recette_ingredient (recette_id, position, ingredient_id, quantite, unite) VALUES (?, ?, ?, ?, ?)',
    );
    ingredients.forEach((i, position) => ligne.run(id, position, this.ingredients.trouverOuCreer(i.nom), i.quantite, i.unite));
    const etape = this.base.db.prepare('INSERT INTO etape (recette_id, position, texte) VALUES (?, ?, ?)');
    etapes.forEach((texte, position) => etape.run(id, position, texte));
  }
}
