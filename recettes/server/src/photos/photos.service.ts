import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Configuration } from '../configuration.js';
import { CONFIGURATION } from '../jetons.js';

export const TAILLE_MAX_PHOTO = 8 * 1024 * 1024;

/** Fichiers des photos. La base dit lesquels appartiennent à quelle recette. */
@Injectable()
export class PhotosService {
  private readonly journal = new Logger(PhotosService.name);
  private readonly dossier: string;

  constructor(@Inject(CONFIGURATION) { dossierDonnees }: Configuration) {
    this.dossier = join(dossierDonnees, 'photos');
    mkdirSync(this.dossier, { recursive: true });
  }

  async enregistrer(contenu: unknown): Promise<string> {
    // Le type annoncé ne prouve rien : on vérifie la signature JPEG.
    if (!Buffer.isBuffer(contenu) || contenu.length < 4 || contenu.readUIntBE(0, 3) !== 0xffd8ff) {
      throw new BadRequestException('Photo illisible : une image JPEG est attendue.');
    }
    const id = randomUUID();
    await writeFile(this.chemin(id), contenu, { flag: 'wx' });
    return id;
  }

  /** Un fichier resté en trop est sans conséquence : on le signale sans faire échouer la demande. */
  async supprimer(ids: string[]) {
    for (const id of ids) {
      await rm(this.chemin(id), { force: true }).catch((e: Error) => this.journal.warn(`Photo ${id} non effacée : ${e.message}`));
    }
  }

  chemin(id: string): string {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new NotFoundException('Photo introuvable.');
    return join(this.dossier, `${id}.jpg`);
  }
}
