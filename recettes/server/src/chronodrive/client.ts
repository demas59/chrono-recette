import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import type { Configuration } from '../configuration.js';
import { CONFIGURATION } from '../jetons.js';
import type { PanierApi } from './panier.js';
import { lireProduit, type Produit, type ProduitApi } from './produit.js';

/** `code` permet à l'interface de proposer la bonne action. */
export class ErreurChronodrive extends HttpException {
  constructor(message: string, readonly code: 'jeton' | 'magasin' | 'service' | 'introuvable' = 'service') {
    super({ message, code }, 422);
  }
}

export interface Magasin {
  id: string;
  nom: string;
  ville: string;
}

export interface Acces {
  jeton: string;
  magasin: string;
}

type Service = 'CARTS' | 'CUSTOMERS' | 'PRODUCTS' | 'SITES';
const SERVICES: Service[] = ['CARTS', 'CUSTOMERS', 'PRODUCTS', 'SITES'];
const DELAI = 20_000;

/**
 * Seul point de contact avec l'API non documentée de Chronodrive (docs/adr/0001).
 * Limité à la recherche de produits et au panier : jamais les commandes ni les paiements.
 */
@Injectable()
export class ClientChronodrive {
  private readonly journal = new Logger(ClientChronodrive.name);
  private readonly api: string;
  private cles: Promise<Record<Service, string>> | null = null;
  private magasins: { liste: Magasin[]; lusLe: number } | null = null;

  constructor(@Inject(CONFIGURATION) configuration: Configuration) {
    this.api = configuration.apiChronodrive ?? 'https://api.chronodrive.com';
  }

  async listerMagasins(): Promise<Magasin[]> {
    if (!this.magasins || Date.now() - this.magasins.lusLe > 86_400_000) {
      const { content = [] } = await this.appeler<{ content?: { id: string; name: string; location?: { city?: string } }[] }>(
        'GET', '/v1/sites?size=200', 'SITES',
      );
      const liste = content.map((m) => ({ id: String(m.id), nom: m.name, ville: m.location?.city ?? '' }));
      this.magasins = { liste: liste.sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), lusLe: Date.now() };
    }
    return this.magasins.liste;
  }

  async chercher(terme: string, magasin: string): Promise<Produit[]> {
    const { content = [] } = await this.appeler<{ content?: ProduitApi[] }>(
      'GET', `/v1/products?searchTerm=${encodeURIComponent(terme)}`, 'PRODUCTS', { magasin },
    );
    return content.map(lireProduit).filter((p) => p !== null);
  }

  /** null si le produit n'existe pas dans ce magasin. */
  async lireProduit(id: string, magasin: string): Promise<Produit | null> {
    try {
      return lireProduit(await this.appeler<ProduitApi>('GET', `/v1/products/${encodeURIComponent(id)}`, 'PRODUCTS', { magasin }));
    } catch (erreur) {
      if (erreur instanceof ErreurChronodrive && erreur.code === 'introuvable') return null;
      throw erreur;
    }
  }

  /** Panier du compte pour ce magasin, ou null s'il n'y en a pas encore. */
  async lirePanier(acces: Acces): Promise<PanierApi | null> {
    const { content } = await this.appeler<{ content?: (PanierApi & { type?: string; isOrdered?: boolean })[] }>(
      'GET', '/v1/customers/me/carts?withCoupons=true', 'CUSTOMERS', acces,
    );
    if (!Array.isArray(content)) throw new ErreurChronodrive('Chronodrive a renvoyé un panier illisible.');
    return content.find((p) => p.type !== 'MAGIC' && !p.isOrdered) ?? null;
  }

  async creerPanier(acces: Acces) {
    await this.appeler('POST', '/v1/carts', 'CARTS', acces);
  }

  /** Ajout relatif : 1 déjà présent + 1 = 2. Ne jamais rejouer après une réponse incertaine. */
  async ajouter(panierId: string, produitId: string, quantite: number, acces: Acces) {
    if (!Number.isInteger(quantite) || quantite < 1) throw new Error('Un envoi ne peut pas réduire le panier.');
    await this.appeler('POST', `/v1/carts/${encodeURIComponent(panierId)}/items`, 'CARTS', acces, {
      content: [{ productId: produitId, quantity: quantite }],
      optimizedMode: true,
    });
  }

  /** Clés publiques du site, lues sur sa page d'accueil. */
  private lireCles() {
    this.cles ??= (async () => {
      const reponse = await fetch('https://www.chronodrive.com/', { signal: AbortSignal.timeout(DELAI) });
      const html = await reponse.text();
      const cles = SERVICES.map((s) => [s, new RegExp(`CHR_API_${s}_APIKEY"?\\s*:\\s*"([^"]+)"`).exec(html)?.[1]]);
      if (cles.some(([, cle]) => !cle)) throw new Error(`configuration du site introuvable (HTTP ${reponse.status})`);
      return Object.fromEntries(cles) as Record<Service, string>;
    })();
    this.cles.catch(() => (this.cles = null));
    return this.cles;
  }

  private async appeler<T>(methode: 'GET' | 'POST', chemin: string, service: Service, acces: Partial<Acces> = {}, corps?: unknown): Promise<T> {
    let reponse: Response;
    let texte: string;
    try {
      const entetes: Record<string, string> = { 'x-api-key': (await this.lireCles())[service], 'x-chronodrive-site-mode': 'DRIVE' };
      if (acces.magasin) entetes['x-chronodrive-site-id'] = acces.magasin;
      // Le jeton ne part que vers les routes du panier.
      if (acces.jeton && (service === 'CARTS' || service === 'CUSTOMERS')) entetes.authorization = `Bearer ${acces.jeton}`;
      if (corps) entetes['content-type'] = 'application/json';
      reponse = await fetch(this.api + chemin, {
        method: methode,
        headers: entetes,
        ...(corps ? { body: JSON.stringify(corps) } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(DELAI),
      });
      texte = await reponse.text();
    } catch (erreur) {
      this.journal.warn(`${methode} ${service} : ${(erreur as Error).message}`);
      throw new ErreurChronodrive('Chronodrive ne répond pas. Réessayez dans un instant.');
    }
    if (!reponse.ok) {
      this.journal.warn(`${methode} ${service} : HTTP ${reponse.status}`);
      if (reponse.status === 401 && acces.jeton) throw new ErreurChronodrive('Chronodrive refuse ce jeton. Copiez-en un nouveau.', 'jeton');
      if (reponse.status === 404) throw new ErreurChronodrive('Introuvable chez Chronodrive.', 'introuvable');
      if (reponse.status === 403) this.cles = null; // Les clés publiques ont pu changer.
      throw new ErreurChronodrive(`Chronodrive a refusé la demande (HTTP ${reponse.status}).`);
    }
    try {
      return JSON.parse(texte) as T;
    } catch {
      if (methode === 'POST') return undefined as T; // L'ajout est vérifié en relisant le panier.
      throw new ErreurChronodrive('Chronodrive a renvoyé une réponse illisible.');
    }
  }
}
