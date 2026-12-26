import { BadRequestException, Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BaseService } from '../base/base.service.js';
import type { Configuration } from '../configuration.js';
import { CONFIGURATION } from '../jetons.js';
import { type Acces, ErreurChronodrive } from './client.js';

/** Propriétaire du jeton saisi dans l'onglet Configuration de Home Assistant. */
const CONFIGURATION_HA = 'configuration-home-assistant';

interface Session {
  jeton: string;
  expire: number;
  /** Utilisable par les autres comptes Home Assistant du foyer. */
  partage: boolean;
}

/**
 * Jetons gardés en mémoire seulement, un par utilisateur Home Assistant, donc valables sur tous ses appareils.
 * L'application ne les écrit ni sur le disque ni dans le journal. Celui de l'onglet Configuration y est déposé par
 * Home Assistant : il est effacé dès sa lecture.
 */
@Injectable()
export class SessionService implements OnModuleInit {
  private readonly journal = new Logger(SessionService.name);
  private readonly jetons = new Map<string, Session>();

  /** Pourquoi le jeton de l'onglet Configuration n'a pas été accepté. */
  private refus: string | null = null;

  constructor(
    private readonly base: BaseService,
    @Inject(CONFIGURATION) private readonly configuration: Configuration,
  ) {}

  onModuleInit() {
    const fichier = join(this.configuration.dossierDonnees, 'options.json');
    if (!existsSync(fichier)) return;
    let jeton: unknown;
    try {
      jeton = JSON.parse(readFileSync(fichier, 'utf8')).jeton_chronodrive;
    } catch {
      this.journal.warn('Options de Home Assistant illisibles.');
    }
    if (typeof jeton !== 'string' || !jeton.trim()) return;
    try {
      this.ouvrir(CONFIGURATION_HA, jeton, true);
      this.journal.log('Jeton de l’onglet Configuration lu.');
    } catch (erreur) {
      this.refus = (erreur as Error).message;
      this.journal.warn(`Jeton de l’onglet Configuration refusé : ${this.refus}`);
    }
    void this.effacerOption(fichier);
  }

  /** Vide la copie du dossier de données, puis l'option gardée par le Supervisor. */
  private async effacerOption(fichier: string) {
    try {
      writeFileSync(fichier, '{}');
      const reponse = await fetch('http://supervisor/addons/self/options', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.configuration.cleSupervisor}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ options: {} }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
    } catch (erreur) {
      this.journal.warn(`Le jeton n’a pas pu être effacé de l’onglet Configuration (${(erreur as Error).message}). Videz le champ vous-même.`);
    }
  }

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
    this.refus = null;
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
      /** Vrai quand le jeton vient de l'onglet Configuration de Home Assistant. */
      configuration: session !== undefined && session === this.jetons.get(CONFIGURATION_HA),
      refus: this.refus,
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
