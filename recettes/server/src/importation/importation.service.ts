import { BadRequestException, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { BaseService } from '../base/base.service.js';
import { lirePage } from './lire-page.js';

const DELAI = 15_000;
const TAILLE_MAX = 5 * 1024 * 1024;

/** Adresse normalisée d'une recette Marmiton, ou null. Accepte un texte de partage contenant le lien. */
export function lienMarmiton(texte: string): string | null {
  const brut = /(?:https?:\/\/)?(?:[\w-]+\.)?marmiton\.org\/\S+/i.exec(texte)?.[0];
  if (!brut) return null;
  let url: URL;
  try {
    url = new URL(/^https?:/i.test(brut) ? brut : `https://${brut}`);
  } catch {
    return null;
  }
  if (!['marmiton.org', 'www.marmiton.org', 'm.marmiton.org'].includes(url.hostname)) return null;
  const chemin = /^\/recettes\/recette_[\w%-]+\.aspx/i.exec(url.pathname)?.[0];
  return chemin ? `https://www.marmiton.org${chemin}` : null;
}

const lienImage = (texte: string) => {
  const url = URL.canParse(texte) ? new URL(texte) : null;
  return url?.protocol === 'https:' && url.hostname === 'assets.afcdn.com' && !url.port && /\.jpe?g$/i.test(url.pathname) ? url.href : null;
};

@Injectable()
export class ImportationService {
  private readonly journal = new Logger(ImportationService.name);

  constructor(private readonly base: BaseService) {}

  /** Lit la recette sans l'enregistrer : le foyer la relit d'abord. */
  async importer(texte: string) {
    const source = lienMarmiton(texte);
    if (!source) {
      throw new BadRequestException('Collez le lien d’une recette Marmiton, par exemple https://www.marmiton.org/recettes/recette_….aspx');
    }
    let html: string;
    try {
      html = (await this.telecharger(source, lienMarmiton)).toString('utf8');
    } catch (erreur) {
      this.journal.warn(`Lecture de ${source} impossible : ${(erreur as Error).message}`);
      throw new UnprocessableEntityException(
        erreur instanceof PageAbsente ? 'Cette recette n’existe pas ou plus sur Marmiton.' : 'Marmiton n’a pas répondu correctement. Réessayez plus tard.',
      );
    }
    const page = lirePage(html);
    if (!page) throw new UnprocessableEntityException('Aucune recette lisible à cette adresse.');
    const { images, ...recette } = page;
    const connue = this.base.db.prepare('SELECT id FROM recette WHERE source = ? LIMIT 1').get(source);
    return { ...recette, source, dejaImportee: connue ? Number(connue.id) : null, photo: await this.lirePhoto(images) };
  }

  /** Photo en base64. Son absence ne doit pas empêcher l'import. */
  private async lirePhoto(images: string[]): Promise<string | null> {
    const lien = images.map(lienImage).find((l) => l !== null);
    if (!lien) return null;
    try {
      const contenu = await this.telecharger(lien, lienImage);
      return contenu.length > 3 && contenu.readUIntBE(0, 3) === 0xffd8ff ? contenu.toString('base64') : null;
    } catch (erreur) {
      this.journal.warn(`Photo non récupérée : ${(erreur as Error).message}`);
      return null;
    }
  }

  /** Chaque redirection repasse par le contrôle d'adresse : le serveur ne peut pas être détourné vers le réseau de la maison. */
  private async telecharger(depart: string, autoriser: (url: string) => string | null): Promise<Buffer> {
    const signal = AbortSignal.timeout(DELAI);
    let adresse = depart;
    for (let sauts = 0; sauts < 4; sauts++) {
      const reponse = await fetch(adresse, { redirect: 'manual', signal, headers: { 'Accept-Language': 'fr' } });
      if (reponse.status >= 300 && reponse.status < 400) {
        await reponse.body?.cancel();
        const suite = autoriser(new URL(reponse.headers.get('location') ?? '', adresse).href);
        if (!suite) throw new PageAbsente('redirection hors des recettes');
        adresse = suite;
        continue;
      }
      if (reponse.status === 404 || reponse.status === 410) throw new PageAbsente(`HTTP ${reponse.status}`);
      if (!reponse.ok || !reponse.body) throw new Error(`HTTP ${reponse.status}`);
      const morceaux: Uint8Array[] = [];
      let taille = 0;
      for await (const morceau of reponse.body) {
        taille += morceau.length;
        if (taille > TAILLE_MAX) throw new Error('réponse trop volumineuse');
        morceaux.push(morceau);
      }
      return Buffer.concat(morceaux);
    }
    throw new Error('trop de redirections');
  }
}

class PageAbsente extends Error {}
