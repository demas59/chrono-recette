import { BadRequestException, Injectable } from '@nestjs/common';
import { BaseService } from '../base/base.service.js';
import { type Acces, ErreurChronodrive } from './client.js';

interface Session {
  jeton: string;
  expire: number;
  /** Utilisable par les autres comptes Home Assistant du foyer. */
  partage: boolean;
}

/**
 * Jetons gardés en mémoire seulement, un par utilisateur Home Assistant, donc valables sur tous ses appareils.
 * Jamais sur le disque ni dans le journal.
 */
@Injectable()
export class SessionService {
  private readonly jetons = new Map<string, Session>();

  constructor(private readonly base: BaseService) {}

  ouvrir(utilisateur: string, saisie: string, partage: boolean) {
    const jeton = /[\w-]+\.[\w-]+\.[\w-]+/.exec(saisie)?.[0];
    let expire = 0;
    try {
      expire = Number(JSON.parse(Buffer.from(jeton!.split('.')[1], 'base64url').toString()).exp) * 1000;
    } catch {
      // Traité juste en dessous.
    }
    if (!jeton || !(expire > 0)) throw new BadRequestException('Ce texte n’est pas un jeton Chronodrive. Recommencez la copie depuis le site.');
    if (expire <= Date.now()) throw new BadRequestException('Ce jeton a expiré. Rechargez la page Chronodrive, puis copiez-en un nouveau.');
    this.jetons.set(utilisateur, { jeton, expire, partage });
    return this.etat(utilisateur);
  }

  /** Oublie le jeton de cette personne, jamais celui d'une autre. */
  fermer(utilisateur: string) {
    this.jetons.delete(utilisateur);
  }

  /** Oublie le jeton que Chronodrive vient de refuser, sauf s'il a été remplacé entre-temps. */
  oublier(jeton: string) {
    for (const [utilisateur, session] of this.jetons) if (session.jeton === jeton) this.jetons.delete(utilisateur);
  }

  etat(utilisateur: string) {
    const session = this.trouver(utilisateur);
    return {
      expire: session ? new Date(session.expire).toISOString() : null,
      partage: session?.partage ?? false,
      /** Faux quand le jeton vient d'un autre membre du foyer. */
      personnel: this.jetons.has(utilisateur),
    };
  }

  /** Son propre jeton d'abord, sinon celui qu'un membre du foyer partage. */
  private trouver(utilisateur: string): Session | undefined {
    for (const [id, { expire }] of this.jetons) if (expire <= Date.now()) this.jetons.delete(id);
    return this.jetons.get(utilisateur) ?? [...this.jetons.values()].find((x) => x.partage);
  }

  magasin(): string {
    const id = this.base.lireReglage('magasin');
    if (!id) throw new ErreurChronodrive('Choisissez d’abord votre magasin dans les réglages.', 'magasin');
    return id;
  }

  acces(utilisateur: string): Acces {
    const magasin = this.magasin();
    const session = this.trouver(utilisateur);
    if (!session) throw new ErreurChronodrive('Connectez Chronodrive avant l’envoi.', 'jeton');
    return { jeton: session.jeton, magasin };
  }
}
