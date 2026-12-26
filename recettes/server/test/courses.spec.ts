import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { creerApplication } from '../src/application.js';
import { calculer } from '../src/courses/conditionnement.js';

const besoin = (g = 0, ml = 0, pieces = 0) => ({ g, ml, pieces });
const paquet = (unite: 'g' | 'ml' | 'piece' | null, contenu: number, poids: number | null = null) => ({ unite, contenu, poids });

describe('conditionnement', () => {
  it.each([
    ['700 g en paquets de 500 g', besoin(700), paquet('g', 500), null, 2, 300],
    ['500 g tout juste', besoin(500), paquet('g', 500), null, 1, 0],
    ['erreur d’arrondi', besoin((0.1 + 0.2) * 1000), paquet('g', 300), null, 1, 0],
    ['4 œufs par 6', besoin(0, 0, 4), paquet('piece', 6), null, 1, 2],
    ['cuillères de farine', besoin(0, 30), paquet('g', 1000), null, 1, 970],
    ['3 oignons de 150 g au kilo', besoin(0, 0, 3), paquet('g', 1000), 150, 1, 550],
    ['300 g d’oignons vendus par pièce de 180 g', besoin(300), paquet('piece', 1, 180), null, 2, 0.33],
    ['sans quantité', besoin(), paquet('g', 500), null, 1, null],
  ])('%s', (_, b, p, poids, nombre, surplus) => {
    expect(calculer(b, p, poids, null)).toMatchObject({ nombre, surplus });
  });
  it('demande ce qui manque, sauf si le foyer a choisi un nombre', () => {
    expect(calculer(besoin(0, 0, 3), paquet('g', 1000), null, null)).toEqual({ manque: 'poids' });
    expect(calculer(besoin(300), paquet('piece', 1), null, null)).toEqual({ manque: 'poids' });
    expect(calculer(besoin(300), paquet(null, 0), null, null)).toEqual({ manque: 'nombre' });
    expect(calculer(besoin(300), paquet('g', 1), null, null)).toEqual({ manque: 'nombre' });
    expect(calculer(besoin(0, 0, 3), paquet('g', 1000), null, 2)).toMatchObject({ nombre: 2 });
  });
});

/** Chronodrive en mémoire : ajout relatif, comme le vrai. */
class FauxChronodrive {
  panier: Map<string, number> | null = new Map([['900', 2]]);
  stocks: Record<string, number> = { '1': 50, '2': 50, '3': 50 };
  jetons: (string | null)[] = [];
  /** Permet à un test de perturber un ajout. */
  surAjout: (id: string, n: number) => Response | null = () => null;
  surLecture: () => Response | null = () => null;
  ajouts = 0;

  readonly fetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
    const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });
    if (url === 'https://www.chronodrive.com/') {
      return new Response(['CARTS', 'CUSTOMERS', 'PRODUCTS', 'SITES'].map((s) => `CHR_API_${s}_APIKEY:"cle"`).join());
    }
    const { pathname } = new URL(url);
    const jeton = new Headers(options.headers).get('authorization');
    if (/products|sites/.test(pathname) && jeton) throw new Error('jeton envoyé hors du panier');
    if (pathname === '/v1/sites') return json({ content: [{ id: 1005, name: 'Hallennes' }, { id: 1, name: 'Autre' }] });
    if (pathname === '/v1/products') return json({ content: ['1', '2'].map((id) => ({ ...this.produit(id), images: { thumbnails: ['img/v.gif'] } })) });
    const produit = /^\/v1\/products\/(\d+)$/.exec(pathname)?.[1];
    if (produit) return this.stocks[produit] === undefined ? json({}, 404) : json(this.produit(produit));
    this.jetons.push(jeton);
    if (pathname === '/v1/customers/me/carts') {
      const perturbation = this.surLecture();
      if (perturbation) return perturbation;
      const items = [...(this.panier ?? [])].map(([id, quantity]) => ({ product: { id, labels: { productLabel: `P${id}` } }, quantity }));
      return json({ content: [{ id: 'magique', type: 'MAGIC', items: [] }, ...(this.panier ? [{ id: 'c1', items }] : [])] });
    }
    if (pathname === '/v1/carts') {
      this.panier = new Map();
      return json({ id: 'c1' });
    }
    if (pathname === '/v1/carts/c1/items' && options.method === 'POST') {
      this.ajouts++;
      const [{ productId, quantity }] = JSON.parse(options.body as string).content;
      const perturbation = this.surAjout(productId, quantity);
      if (perturbation) return perturbation;
      this.ajouter(productId, quantity);
      return json({});
    }
    throw new Error(`route interdite : ${options.method} ${pathname}`);
  };

  ajouter(id: string, n: number) {
    this.panier!.set(id, (this.panier!.get(id) ?? 0) + n);
  }

  private produit(id: string) {
    return {
      id, isEligible: true, remainingStock: this.stocks[id], labels: { productLabel: `Produit ${id}`, brandLabel: 'M', unitQuantityLabel: '500 g' },
      packaging: { unit: 'kg', unitMeasure: 0.5, weight: 0.5 }, prices: { defaultPrice: 1.5 }, images: { views: ['img/a.gif'] },
    };
  }
}

const jetonValide = (minutes = 60) => `e30.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + minutes * 60 })).toString('base64url')}.sig`;

describe('courses', () => {
  let dossier: string;
  let app: NestExpressApplication;
  let drive: FauxChronodrive;
  const appel = (methode: 'get' | 'post' | 'put' | 'patch' | 'delete', chemin: string, corps?: object, utilisateur = 'zoe') =>
    request(app.getHttpServer())[methode](`/api/${chemin}`).set('X-Remote-User-Id', utilisateur).send(corps);
  const recette = async (nom: string, ingredients: object[], portions = 4) => (await appel('post', 'recettes', { nom, portions, ingredients, etapes: [] }).expect(201)).body.id as number;
  const liste = async () => (await appel('get', 'liste').expect(200)).body;
  const ligne = async (nom: string) => (await liste()).lignes.find((l: { nom: string }) => l.nom === nom);

  beforeEach(async () => {
    dossier = mkdtempSync(join(tmpdir(), 'courses-'));
    mkdirSync(join(dossier, 'web'));
    writeFileSync(join(dossier, 'web', 'index.html'), '<base href="/">');
    drive = new FauxChronodrive();
    vi.stubGlobal('fetch', drive.fetch);
    app = await creerApplication(
      { port: 0, dossierDonnees: join(dossier, 'data'), dossierWeb: join(dossier, 'web'), adresseIngress: '127.0.0.1', version: 't' },
      { logger: false },
    );
    await app.listen(0, '127.0.0.1');
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await app.close();
    rmSync(dossier, { recursive: true, force: true });
  });

  it('additionne le menu en une ligne par ingrédient et décoche le placard', async () => {
    const pain = await recette('Pain', [{ nom: 'Farine', quantite: 300, unite: 'g' }, { nom: 'Sel', quantite: null, unite: null }]);
    const tarte = await recette('Tarte', [{ nom: 'farine', quantite: 0.2, unite: 'kg' }, { nom: 'Lait', quantite: 1, unite: 'cl' }, { nom: 'Lait', quantite: 2, unite: 'cs' }], 2);
    const sel = (await appel('get', 'ingredients')).body.find((i: { nom: string }) => i.nom === 'Sel').id;
    await appel('patch', `ingredients/${sel}`, { dePlacard: true }).expect(204);
    await appel('post', 'liste').expect(409);
    await appel('put', `menu/${pain}`, { portions: 4 }).expect(204);
    await appel('put', `menu/${tarte}`, { portions: 1 }).expect(204);
    await appel('put', `menu/${tarte}`, { portions: 4 }).expect(204);
    expect((await appel('get', 'menu')).body).toMatchObject([{ nom: 'Pain', portions: 4 }, { nom: 'Tarte', portions: 4, portionsRecette: 2 }]);

    const { body } = await appel('post', 'liste').expect(201);
    expect(body.lignes).toMatchObject([
      { nom: 'Farine', coche: true, besoin: { g: 700 }, produit: null, calcul: null },
      { nom: 'Lait', besoin: { ml: 80 } },
      { nom: 'Sel', coche: false },
    ]);
    expect(body.menuModifie).toBe(false);
    await appel('delete', `menu/${tarte}`).expect(204);
    expect((await liste()).menuModifie).toBe(true);
    await appel('delete', `recettes/${pain}`).expect(204);
    expect((await appel('get', 'menu')).body).toEqual([]);
    await appel('delete', `ingredients/${sel}`).expect(409);
  });

  it('réserve le choix du magasin à la première personne', async () => {
    await appel('get', 'chronodrive/produits?terme=farine').expect(422);
    await appel('put', 'reglages', { magasin: '42' }).expect(422);
    await appel('put', 'reglages', { magasin: '1005' }).expect(204);
    await appel('put', 'reglages', { magasin: '1' }, 'leo').expect(403);
    expect((await appel('get', 'reglages', undefined, 'leo')).body).toEqual({ magasin: { id: '1005', nom: 'Hallennes' }, modifiable: false });
    expect((await appel('get', 'chronodrive/produits?terme=farine').expect(200)).body[0]).toMatchObject({ id: '1', unite: 'g', contenu: 500, stock: 50, image: 'https://static1.chronodrive.com/img/v.gif' });
  });

  /** Farine → produit 1 (2 paquets), Beurre → produit 2 (1 paquet). */
  async function preparer() {
    await appel('put', 'reglages', { magasin: '1005' }).expect(204);
    const id = await recette('Pain', [{ nom: 'Farine', quantite: 700, unite: 'g' }, { nom: 'Beurre', quantite: 100, unite: 'g' }]);
    await appel('put', `menu/${id}`, { portions: 4 });
    await appel('post', 'liste').expect(201);
    await appel('put', `ingredients/${(await ligne('Farine')).ingredientId}/produit`, { produitId: '1' }).expect(204);
    await appel('put', `ingredients/${(await ligne('Beurre')).ingredientId}/produit`, { produitId: '2' }).expect(204);
    await appel('put', 'chronodrive/session', { jeton: `Bearer ${jetonValide()}` }).expect(200);
  }
  async function envoyer() {
    const { empreinte } = (await appel('get', 'envoi/preparation').expect(200)).body;
    await appel('post', 'envoi', { empreinte }).expect(202);
    return vi.waitFor(async () => {
      const { rapport } = (await appel('get', 'envoi')).body;
      expect(rapport.etat).toBe('termine');
      return rapport;
    }, { timeout: 9000, interval: 30 });
  }

  it('envoie, vérifie et laisse le reste du panier intact', async () => {
    await preparer();
    drive.ajouter('2', 1);
    expect(await ligne('Farine')).toMatchObject({ calcul: { nombre: 2, surplus: 300 }, produit: { nom: 'Produit 1' } });
    const { body } = await appel('get', 'envoi/preparation').expect(200);
    expect(body).toMatchObject({ produitsAuPanier: 2, envoyeeLe: null, aCompleter: [] });
    expect(body.articles).toMatchObject([{ produitId: '2', nombre: 1, dejaPresent: 1 }, { produitId: '1', nombre: 2, dejaPresent: 0 }]);
    expect(drive.ajouts).toBe(0);

    const rapport = await envoyer();
    expect(rapport).toMatchObject({ verifie: true, pertes: [], message: null, fait: 2 });
    expect(rapport.lignes).toMatchObject([{ produitId: '2', demande: 1, ajoute: 1 }, { produitId: '1', demande: 2, ajoute: 2, raison: null }]);
    expect([...drive.panier!]).toEqual([['900', 2], ['2', 2], ['1', 2]]);
    expect((await liste()).envoyeeLe).not.toBeNull();
  });

  it('refuse une liste changée depuis la relecture', async () => {
    await preparer();
    const { empreinte } = (await appel('get', 'envoi/preparation')).body;
    await appel('patch', `liste/${(await ligne('Farine')).ingredientId}`, { nombre: 5 }).expect(204);
    await appel('post', 'envoi', { empreinte }).expect(409);
    expect(drive.ajouts).toBe(0);
  });

  it('saute un produit indisponible et envoie le reste', async () => {
    await preparer();
    drive.stocks['1'] = 1;
    expect((await envoyer()).lignes).toMatchObject([{ ajoute: 1 }, { ajoute: 0, raison: 'Il n’en reste que 1.' }]);
  });

  it('ne rejoue pas un ajout incertain qui a abouti', async () => {
    await preparer();
    drive.surAjout = (id, n) => {
      if (id !== '1') return null;
      drive.ajouter(id, n);
      return new Response('', { status: 504 });
    };
    const rapport = await envoyer();
    expect(rapport.lignes[1]).toMatchObject({ ajoute: 2, raison: null });
    expect(drive.ajouts).toBe(2);
  });

  it('signale un article disparu et ne le remet que sur demande', async () => {
    await preparer();
    drive.surAjout = () => (drive.panier!.set('900', 0), null);
    expect((await envoyer()).pertes).toEqual([{ id: '900', nom: 'P900', avant: 2, apres: 0 }]);
    drive.surAjout = () => null;
    await appel('post', 'envoi/remettre', { produitId: '1' }).expect(404);
    expect((await appel('post', 'envoi/remettre', { produitId: '900' }).expect(200)).body.rapport.pertes).toEqual([]);
    expect(drive.panier!.get('900')).toBe(2);
    await appel('post', 'envoi/remettre', { produitId: '900' }).expect(404);
  });

  it('ne modifie rien si le premier relevé échoue', async () => {
    await preparer();
    const { empreinte } = (await appel('get', 'envoi/preparation')).body;
    drive.surLecture = () => new Response('{}', { status: 500 });
    await appel('post', 'envoi', { empreinte }).expect(202);
    await vi.waitFor(async () => expect((await appel('get', 'envoi')).body.rapport).toMatchObject({ etat: 'termine', verifie: false, message: expect.stringContaining('Rien n’a été ajouté') }));
    expect(drive.ajouts).toBe(0);
    expect((await liste()).envoyeeLe).toBeNull();
  });

  it('avertit quand la relecture finale échoue, sans oublier l’envoi', async () => {
    await preparer();
    drive.surAjout = () => ((drive.surLecture = () => new Response('{}', { status: 500 })), null);
    const rapport = await envoyer();
    expect(rapport).toMatchObject({ verifie: false });
    expect(rapport.message).toContain('Vérifiez-le');
    expect((await liste()).envoyeeLe).not.toBeNull();
  });

  it('s’arrête si le jeton est refusé en cours d’envoi', async () => {
    await preparer();
    drive.surAjout = () => new Response('{}', { status: 401 });
    expect(await envoyer()).toMatchObject({ verifie: false, message: expect.stringContaining('expiré') });
    expect(drive.ajouts).toBe(1);
    expect((await appel('get', 'chronodrive/session')).body.expire).toBeNull();
  });

  it('crée le panier s’il n’existe pas, seulement au moment de l’envoi', async () => {
    await preparer();
    drive.panier = null;
    expect((await appel('get', 'envoi/preparation').expect(200)).body.produitsAuPanier).toBe(0);
    expect(drive.panier).toBeNull();
    await envoyer();
    expect(drive.panier).toEqual(new Map([['2', 1], ['1', 2]]));
  });

  it('refuse deux envois simultanés', async () => {
    await preparer();
    const { empreinte } = (await appel('get', 'envoi/preparation')).body;
    const codes = (await Promise.all([appel('post', 'envoi', { empreinte }), appel('post', 'envoi', { empreinte })])).map((r) => r.status);
    expect(codes.toSorted((a, b) => a - b)).toEqual([202, 409]);
    await vi.waitFor(async () => expect((await appel('get', 'envoi')).body.rapport.etat).toBe('termine'));
    await appel('post', 'envoi', { empreinte }).expect(409); // Confirmation déjà utilisée.
    expect(drive.panier!.get('1')).toBe(2);
  });

  it('garde le jeton en mémoire, propre à chaque personne', async () => {
    await preparer();
    await appel('get', 'envoi/preparation', undefined, 'leo').expect(422);
    await appel('put', 'chronodrive/session', { jeton: 'bonjour' }).expect(400);
    await appel('put', 'chronodrive/session', { jeton: jetonValide(-1) }).expect(400);
    await envoyer();
    expect(drive.jetons.every((j) => j?.startsWith('Bearer e30.'))).toBe(true);
    for (const f of readdirSync(join(dossier, 'data'), { withFileTypes: true }).filter((e) => e.isFile())) {
      expect(readFileSync(join(dossier, 'data', f.name)).includes('e30.')).toBe(false);
    }
    await appel('delete', 'chronodrive/session').expect(204);
    await appel('get', 'envoi/preparation').expect(422);
  });

  it('partage le jeton avec le foyer seulement sur demande', async () => {
    await preparer();
    expect((await appel('get', 'chronodrive/session', undefined, 'leo')).body).toEqual({ expire: null, partage: false, personnel: false, configuration: false, refus: null });
    await appel('put', 'chronodrive/session', { jeton: jetonValide(), partage: true }).expect(200);
    expect((await appel('get', 'chronodrive/session', undefined, 'leo')).body).toMatchObject({ expire: expect.any(String), partage: true, personnel: false });
    await appel('get', 'envoi/preparation', undefined, 'leo').expect(200);
    await appel('delete', 'chronodrive/session', undefined, 'leo').expect(204);
    expect((await appel('get', 'chronodrive/session')).body.personnel).toBe(true);
    // Refusé par Chronodrive chez l'un : oublié pour tous.
    drive.surLecture = () => new Response('{}', { status: 401 });
    await appel('get', 'envoi/preparation', undefined, 'leo').expect(422);
    expect((await appel('get', 'chronodrive/session')).body.expire).toBeNull();
  });

  describe('onglet Configuration de Home Assistant', () => {
    const effacements: { cle: string | null; corps: unknown }[] = [];
    let options: string;
    const redemarrer = async (jeton: string, statut = 200) => {
      await app.close();
      effacements.length = 0;
      options = join(dossier, 'data', 'options.json');
      writeFileSync(options, JSON.stringify({ jeton_chronodrive: jeton }));
      vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
        if (url !== 'http://supervisor/addons/self/options') return drive.fetch(url, o);
        effacements.push({ cle: new Headers(o.headers).get('authorization'), corps: JSON.parse(o.body as string) });
        return new Response('{}', { status: statut });
      });
      app = await creerApplication(
        { port: 0, dossierDonnees: join(dossier, 'data'), dossierWeb: join(dossier, 'web'), adresseIngress: '127.0.0.1', version: 't', cleSupervisor: 'cle' },
        { logger: false },
      );
      await app.listen(0, '127.0.0.1');
    };

    it('lit le jeton au démarrage pour tout le foyer, puis l’efface', async () => {
      await preparer();
      const jeton = jetonValide();
      await redemarrer(`Bearer ${jeton}`);
      expect((await appel('get', 'chronodrive/session', undefined, 'leo')).body).toMatchObject({ expire: expect.any(String), partage: true, personnel: false, configuration: true, refus: null });
      await appel('get', 'envoi/preparation', undefined, 'leo').expect(200);
      expect(drive.jetons.at(-1)).toBe(`Bearer ${jeton}`);
      expect(effacements).toEqual([{ cle: 'Bearer cle', corps: { options: {} } }]);
      expect(readFileSync(options, 'utf8')).toBe('{}');
      // Le jeton personnel passe avant.
      await appel('put', 'chronodrive/session', { jeton: jetonValide() }).expect(200);
      expect((await appel('get', 'chronodrive/session')).body).toMatchObject({ personnel: true, configuration: false });
    });

    it('démarre et explique le refus d’un jeton expiré, même si l’effacement échoue', async () => {
      await redemarrer(jetonValide(-1), 500);
      expect((await appel('get', 'chronodrive/session')).body).toMatchObject({ expire: null, configuration: false, refus: expect.stringContaining('expiré') });
      expect(effacements).toHaveLength(1);
      expect(readFileSync(options, 'utf8')).toBe('{}');
    });

    it('ne fait rien quand le champ est vide', async () => {
      await redemarrer('');
      expect((await appel('get', 'chronodrive/session')).body).toMatchObject({ expire: null, refus: null });
      expect(effacements).toHaveLength(0);
    });
  });

  it('demande le poids d’une pièce une seule fois', async () => {
    await appel('put', 'reglages', { magasin: '1005' });
    const id = await recette('Soupe', [{ nom: 'Oignons', quantite: 5, unite: 'piece' }]);
    await appel('put', `menu/${id}`, { portions: 4 });
    await appel('post', 'liste');
    const { ingredientId } = await ligne('Oignons');
    await appel('put', `ingredients/${ingredientId}/produit`, { produitId: '1' }).expect(204);
    expect((await ligne('Oignons')).calcul).toEqual({ manque: 'poids' });
    await appel('patch', `ingredients/${ingredientId}`, { poidsPiece: 150 }).expect(204);
    await appel('post', 'liste');
    expect((await ligne('Oignons')).calcul).toMatchObject({ nombre: 2, surplus: 250, approximatif: true });
  });
});
