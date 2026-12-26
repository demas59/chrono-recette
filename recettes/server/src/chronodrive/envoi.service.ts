import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { setTimeout as attendre } from 'node:timers/promises';
import { BaseService } from '../base/base.service.js';
import { CoursesService } from '../courses/courses.service.js';
import { type Acces, ClientChronodrive, ErreurChronodrive } from './client.js';
import { type Perte, pertes, type Releve, releve } from './panier.js';
import { SessionService } from './session.service.js';

interface Article {
  produitId: string;
  nom: string;
  nombre: number;
  ingredients: string[];
}

export interface Rapport {
  etat: 'encours' | 'termine';
  fait: number;
  total: number;
  /** Le panier a pu être relu après les ajouts. */
  verifie: boolean;
  message: string | null;
  lignes: { produitId: string; nom: string; demande: number; ajoute: number | null; raison: string | null }[];
  pertes: Perte[];
}

@Injectable()
export class EnvoiService {
  private readonly journal = new Logger(EnvoiService.name);
  private readonly rapports = new Map<string, Rapport>();
  /** Un seul envoi à la fois : deux envois croisés fausseraient la comparaison du panier. */
  private occupe = false;

  constructor(
    private readonly base: BaseService,
    private readonly courses: CoursesService,
    private readonly client: ClientChronodrive,
    private readonly sessions: SessionService,
  ) {}

  /** Ce qui partirait maintenant, comparé au panier actuel. Ne modifie rien. */
  async preparer(utilisateur: string) {
    const acces = this.sessions.acces(utilisateur);
    const { articles, aCompleter } = this.articles();
    const [panier, produits] = await Promise.all([this.lire(acces, utilisateur), this.disponibilites(articles, acces.magasin)]);
    const lignes = articles.map((a, i) => ({
      ...a,
      image: produits[i]?.image ?? null,
      prix: produits[i]?.prix ?? null,
      stock: produits[i]?.stock ?? 0,
      dejaPresent: panier?.lignes.get(a.produitId)?.quantite ?? 0,
    }));
    return {
      empreinte: this.empreinte(articles),
      envoyeeLe: this.base.lireReglage('listeEnvoyeeLe') ?? null,
      produitsAuPanier: panier?.lignes.size ?? 0,
      articles: lignes,
      aCompleter,
    };
  }

  rapport(utilisateur: string): Rapport | null {
    return this.rapports.get(utilisateur) ?? null;
  }

  /** Démarre l'envoi et rend la main ; l'interface suit le rapport. */
  demarrer(utilisateur: string, empreinteVue: string): Rapport {
    const acces = this.sessions.acces(utilisateur);
    const { articles } = this.articles();
    if (!articles.length) throw new ConflictException('La liste ne contient aucun produit à envoyer.');
    if (this.empreinte(articles) !== empreinteVue) throw new ConflictException('La liste a changé entre-temps. Relisez-la avant l’envoi.');
    this.reserver();
    const rapport: Rapport = {
      etat: 'encours',
      fait: 0,
      total: articles.length,
      verifie: false,
      message: null,
      lignes: articles.map((a) => ({ produitId: a.produitId, nom: a.nom, demande: a.nombre, ajoute: null, raison: null })),
      pertes: [],
    };
    this.rapports.set(utilisateur, rapport);
    void this.envoyer(utilisateur, acces, articles, rapport)
      .catch((erreur: unknown) => {
        // Les ajouts ne lèvent pas d'erreur : un arrêt ici précède le premier ajout.
        rapport.message = `${texteErreur(erreur)} Rien n’a été ajouté au panier.`;
        if (!(erreur instanceof ErreurChronodrive)) this.journal.error(erreur);
      })
      .finally(() => {
        rapport.etat = 'termine';
        this.occupe = false;
      });
    return rapport;
  }

  private async envoyer(utilisateur: string, acces: Acces, articles: Article[], rapport: Rapport) {
    const produits = await this.disponibilites(articles, acces.magasin);
    // Relevé avant : s'il échoue, rien n'est modifié.
    let panier = await this.lire(acces, utilisateur);
    if (!panier) {
      await this.client.creerPanier(acces);
      panier = await this.lire(acces, utilisateur);
      if (!panier) throw new ErreurChronodrive('Aucun panier trouvé pour ce magasin. Ajoutez un article sur le site, puis réessayez.');
    }
    const avant = panier.lignes;

    const envoiPrecedent = this.base.lireReglage('listeEnvoyeeLe') ?? null;
    let tente = false;
    for (const [i, article] of articles.entries()) {
      const ligne = rapport.lignes[i];
      const stock = produits[i]?.stock ?? 0;
      if (stock < article.nombre) {
        ligne.ajoute = 0;
        ligne.raison = stock ? `Il n’en reste que ${stock}.` : 'Indisponible dans ce magasin.';
      } else {
        // Noté avant le premier ajout : un arrêt brutal ne doit pas faire oublier un envoi partiel.
        if (!tente) this.base.ecrireReglage('listeEnvoyeeLe', new Date().toISOString());
        tente = true;
        try {
          await this.client.ajouter(panier.id, article.produitId, article.nombre, acces);
        } catch (erreur) {
          // Pas de nouvel essai : l'ajout a pu aboutir malgré l'erreur. La relecture fait foi.
          ligne.raison = texteErreur(erreur);
          if (erreur instanceof ErreurChronodrive && erreur.code === 'jeton') {
            this.sessions.fermer(utilisateur);
            rapport.message = 'Le jeton a expiré pendant l’envoi. Vérifiez votre panier sur le site Chronodrive.';
            break;
          }
          await attendre(1000);
        }
      }
      rapport.fait++;
    }
    if (!tente) {
      rapport.verifie = true;
      return;
    }
    if (rapport.message) return;

    const apres = await this.relire(acces, utilisateur);
    if (!apres) {
      rapport.message = 'Le panier n’a pas pu être relu après l’envoi. Vérifiez-le sur le site Chronodrive avant de recommencer.';
      return;
    }
    rapport.pertes = pertes(avant, apres);
    for (const ligne of rapport.lignes) {
      const ecart = (apres.get(ligne.produitId)?.quantite ?? 0) - (avant.get(ligne.produitId)?.quantite ?? 0);
      ligne.ajoute = Math.max(0, ecart);
      if (ligne.ajoute >= ligne.demande) ligne.raison = null;
      else ligne.raison ??= ligne.ajoute ? 'Chronodrive n’en a ajouté qu’une partie.' : 'Chronodrive ne l’a pas ajouté.';
    }
    rapport.verifie = true;
    if (rapport.lignes.every((l) => !l.ajoute)) this.base.ecrireReglage('listeEnvoyeeLe', envoiPrecedent);
  }

  /** Remet la quantité manquante d'un article signalé comme perdu, à la demande du foyer seulement. */
  async remettre(utilisateur: string, produitId: string): Promise<Rapport> {
    const acces = this.sessions.acces(utilisateur);
    const rapport = this.rapports.get(utilisateur);
    const perte = rapport?.pertes.find((p) => p.id === produitId);
    if (!rapport || !perte) throw new NotFoundException('Cet article n’est plus signalé comme manquant.');
    this.reserver();
    try {
      const panier = await this.lire(acces, utilisateur);
      if (!panier) throw new ErreurChronodrive('Le panier est introuvable. Vérifiez-le sur le site Chronodrive.');
      const manque = perte.avant - (panier.lignes.get(produitId)?.quantite ?? 0);
      let echec: unknown;
      if (manque > 0) await this.client.ajouter(panier.id, produitId, manque, acces).catch((erreur: unknown) => (echec = erreur));
      const apres = await this.relire(acces, utilisateur);
      if (!apres) throw new ErreurChronodrive('Le panier n’a pas pu être relu. Vérifiez-le sur le site Chronodrive.');
      perte.apres = apres.get(produitId)?.quantite ?? 0;
      if (perte.apres < perte.avant) throw echec ?? new ErreurChronodrive('Chronodrive n’a pas remis cet article en entier.');
      rapport.pertes = rapport.pertes.filter((p) => p !== perte);
      return rapport;
    } finally {
      this.occupe = false;
    }
  }

  /** Change à chaque envoi : une même confirmation ne peut servir deux fois. */
  private empreinte(articles: Article[]) {
    const contenu = articles.map((a) => `${a.produitId}x${a.nombre}`).sort().join(',');
    return `${this.base.lireReglage('listeEnvoyeeLe') ?? ''}|${contenu}`;
  }

  private reserver() {
    if (this.occupe) throw new ConflictException('Un envoi est déjà en cours.');
    this.occupe = true;
  }

  /** Lignes cochées, regroupées par produit. */
  private articles() {
    const parProduit = new Map<string, Article>();
    const aCompleter: string[] = [];
    for (const l of this.courses.lireListe().lignes) {
      if (!l.coche) continue;
      if (!l.produit || !l.calcul || 'manque' in l.calcul) {
        aCompleter.push(l.nom);
        continue;
      }
      const article = parProduit.get(l.produit.id);
      if (article) {
        article.nombre += l.calcul.nombre;
        article.ingredients.push(l.nom);
      } else {
        const nom = [l.produit.nom, l.produit.marque, l.produit.conditionnement].filter(Boolean).join(' - ');
        parProduit.set(l.produit.id, { produitId: l.produit.id, nom, nombre: l.calcul.nombre, ingredients: [l.nom] });
      }
    }
    return { articles: [...parProduit.values()], aCompleter };
  }

  private async disponibilites(articles: Article[], magasin: string) {
    const resultats: Awaited<ReturnType<ClientChronodrive['lireProduit']>>[] = [];
    // Par petits groupes, pour ménager l'API.
    for (let i = 0; i < articles.length; i += 5) {
      resultats.push(...(await Promise.all(articles.slice(i, i + 5).map((a) => this.client.lireProduit(a.produitId, magasin)))));
    }
    return resultats;
  }

  private async lire(acces: Acces, utilisateur: string): Promise<{ id: string; lignes: Releve } | null> {
    try {
      const panier = await this.client.lirePanier(acces);
      return panier && { id: String(panier.id), lignes: releve(panier) };
    } catch (erreur) {
      if (erreur instanceof ErreurChronodrive) {
        if (erreur.code === 'jeton') this.sessions.fermer(utilisateur);
        throw erreur;
      }
      throw new ErreurChronodrive(`Le panier est illisible : ${(erreur as Error).message}.`);
    }
  }

  /** Relire est sans risque : on insiste avant de renoncer à la vérification. */
  private async relire(acces: Acces, utilisateur: string): Promise<Releve | null> {
    for (let essai = 0; essai < 3; essai++) {
      if (essai) await attendre(1500);
      try {
        const panier = await this.lire(acces, utilisateur);
        if (panier) return panier.lignes;
      } catch (erreur) {
        this.journal.warn(`Relecture du panier : ${texteErreur(erreur)}`);
        if (erreur instanceof ErreurChronodrive && erreur.code === 'jeton') return null;
      }
    }
    return null;
  }
}

function texteErreur(erreur: unknown): string {
  return erreur instanceof ErreurChronodrive ? erreur.message : 'L’envoi a échoué.';
}
