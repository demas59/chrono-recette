import { BadRequestException, Injectable } from '@nestjs/common';
import { BaseService } from '../base/base.service.js';
import { type Acces, ErreurChronodrive } from './client.js';

/** Jetons gardés en mémoire seulement, un par utilisateur Home Assistant. Jamais sur le disque ni dans le journal. */
@Injectable()
export class SessionService {
  private readonly jetons = new Map<string, { jeton: string; expire: number }>();

  constructor(private readonly base: BaseService) {}

  ouvrir(utilisateur: string, saisie: string) {
    const jeton = /[\w-]+\.[\w-]+\.[\w-]+/.exec(saisie)?.[0];
    let expire = 0;
    try {
      expire = Number(JSON.parse(Buffer.from(jeton!.split('.')[1], 'base64url').toString()).exp) * 1000;
    } catch {
      // Traité juste en dessous.
    }
    if (!jeton || !(expire > 0)) throw new BadRequestException('Ce texte n’est pas un jeton Chronodrive. Recommencez la copie depuis le site.');
    if (expire <= Date.now()) throw new BadRequestException('Ce jeton a expiré. Rechargez la page Chronodrive, puis copiez-en un nouveau.');
    this.jetons.set(utilisateur, { jeton, expire });
    return this.etat(utilisateur);
  }

  fermer(utilisateur: string) {
    this.jetons.delete(utilisateur);
  }

  etat(utilisateur: string) {
    const session = this.jetons.get(utilisateur);
    if (session && session.expire <= Date.now()) this.jetons.delete(utilisateur);
    else if (session) return { expire: new Date(session.expire).toISOString() };
    return { expire: null };
  }

  magasin(): string {
    const id = this.base.lireReglage('magasin');
    if (!id) throw new ErreurChronodrive('Choisissez d’abord votre magasin dans les réglages.', 'magasin');
    return id;
  }

  acces(utilisateur: string): Acces {
    const magasin = this.magasin();
    if (!this.etat(utilisateur).expire) throw new ErreurChronodrive('Connectez Chronodrive avant l’envoi.', 'jeton');
    return { jeton: this.jetons.get(utilisateur)!.jeton, magasin };
  }
}
