import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CONFIGURATION } from '../jetons.js';
import type { Configuration } from '../configuration.js';
import { migrations } from './migrations.js';

@Injectable()
export class BaseService implements OnModuleDestroy {
  readonly db: DatabaseSync;

  constructor(@Inject(CONFIGURATION) { dossierDonnees }: Configuration) {
    mkdirSync(dossierDonnees, { recursive: true });
    this.db = new DatabaseSync(join(dossierDonnees, 'recettes.db'));
    try {
      migrer(this.db);
    } catch (erreur) {
      this.db.close();
      throw erreur;
    }
  }

  lireReglage(cle: string): string | undefined {
    const ligne = this.db.prepare('SELECT valeur FROM reglage WHERE cle = ?').get(cle);
    return ligne?.valeur as string | undefined;
  }

  onModuleDestroy() {
    this.db.close();
  }
}

export function migrer(db: DatabaseSync, liste = migrations) {
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version);
  if (version > liste.length) {
    throw new Error(`Base en version ${version}, plus récente que l'application (${liste.length}) : mettez l'application à jour.`);
  }
  for (let i = version; i < liste.length; i++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(liste[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (erreur) {
      db.exec('ROLLBACK');
      throw erreur;
    }
  }
}
