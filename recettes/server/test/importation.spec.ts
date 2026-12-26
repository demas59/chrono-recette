import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { creerApplication } from '../src/application.js';
import { lienMarmiton } from '../src/importation/importation.service.js';
import { lireIngredient } from '../src/importation/lire-ingredient.js';
import { lirePage } from '../src/importation/lire-page.js';

const LIEN = 'https://www.marmiton.org/recettes/recette_soupe-inventee_123.aspx';
const IMAGE = 'https://assets.afcdn.com/recipe/1/soupe.jpg';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]);
const recette = {
  '@type': 'Recipe',
  name: 'Soupe inventée',
  recipeYield: '6 personnes',
  image: [IMAGE.replace('.jpg', '.webp'), IMAGE],
  recipeIngredient: ['1 kg de carottes', '1 pincée de sel'],
  recipeInstructions: [{ '@type': 'HowToStep', text: 'Couper.' }, { '@type': 'HowToStep', text: 'Cuire &amp; mixer.' }],
};
const page = (r: object) =>
  `<script type="application/ld+json">{cassé</script><script type="application/ld+json">${JSON.stringify([{ '@type': 'WebSite' }, r])}</script>`;

describe('ingrédients Marmiton', () => {
  it.each([
    ['250 g de farine', 250, 'g', 'Farine'],
    ["500 g d'oignons", 500, 'g', 'Oignons'],
    ["25 cl d’eau", 25, 'cl', 'Eau'],
    ['1,5 l de lait', 1.5, 'l', 'Lait'],
    ['2 dl de crème', 20, 'cl', 'Crème'],
    ['1/2 litre de bouillon', 0.5, 'l', 'Bouillon'],
    ['1 1/2 kg de pommes', 1.5, 'kg', 'Pommes'],
    ['1½ kg de pommes', 1.5, 'kg', 'Pommes'],
    ['½ citron', 0.5, 'piece', 'Citron'],
    ['3 oeufs', 3, 'piece', 'Oeufs'],
    ['2 à 3 carottes', 3, 'piece', 'Carottes'],
    ['1 cuillère à café de sucre en poudre', 1, 'cc', 'Sucre en poudre'],
    ["3 cuillères à soupe d'huile", 3, 'cs', 'Huile'],
    ['2 c. à soupe rases de cacao', 2, 'cs', 'Cacao'],
    ["2 gousses d'ail", 2, 'piece', "Gousses d'ail"],
    ['6 tranches de jambon blanc', 6, 'piece', 'Tranches de jambon blanc'],
    ['100 g de la crème du voisin', 100, 'g', 'Crème du voisin'],
    ['1 pincée de sel', null, null, 'Sel'],
    ['sel', null, null, 'Sel'],
    ["huile d'olive", null, null, "Huile d'olive"],
    ['0 g de sucre', null, null, 'Sucre'],
    ['1 gros oignon', 1, 'piece', 'Gros oignon'],
    ['1 lapin', 1, 'piece', 'Lapin'],
    ['1/0 pomme', null, null, 'Pomme'],
  ])('%s', (texte, quantite, unite, nom) => {
    expect(lireIngredient(texte)).toEqual({ quantite, unite, nom });
  });
  it('ignore une ligne sans nom', () => {
    expect(lireIngredient('  ')).toBeNull();
    expect(lireIngredient('200 g')).toBeNull();
  });
});

describe('page Marmiton', () => {
  it('signale un rendement qui n’est pas en personnes', () => {
    expect(lirePage(page({ ...recette, recipeYield: '15 biscuits' }))).toMatchObject({ portions: 15, rendement: '15 biscuits' });
    expect(lirePage(page({ ...recette, recipeYield: '80 bouchées' }))).toMatchObject({ portions: 4, rendement: '80 bouchées' });
    expect(lirePage(page({ ...recette, recipeYield: undefined }))).toMatchObject({ portions: 4, rendement: null });
  });
  it('lit les étapes en sections et découpe les trop longues', () => {
    const etapes = [{ '@type': 'HowToSection', itemListElement: [{ text: 'A' }, { text: 'x'.repeat(2500) }] }];
    expect(lirePage(page({ ...recette, recipeInstructions: etapes }))!.etapes.map((e) => e.length)).toEqual([1, 2000, 500]);
  });
  it('retire le suffixe commercial du titre', () => {
    expect(lirePage(page({ ...recette, name: 'Bœuf : la vraie recette : la meilleure recette' }))!.nom).toBe('Bœuf : la vraie recette');
  });
  it('ne trouve rien dans une page sans recette', () => {
    expect(lirePage('<html></html>')).toBeNull();
  });
});

describe('liens', () => {
  it.each([
    LIEN,
    `${LIEN}?utm=1#avis`,
    'http://marmiton.org/recettes/recette_soupe-inventee_123.aspx',
    'www.marmiton.org/recettes/recette_soupe-inventee_123.aspx',
    `Regarde cette recette ! ${LIEN} (via l’appli)`,
  ])('accepte %s', (texte) => expect(lienMarmiton(texte)).toBe(LIEN));
  it.each([
    '',
    'https://www.marmiton.org/',
    'https://exemple.fr/recettes/recette_x_1.aspx',
    'https://www.marmiton.org.pirate.fr/recettes/recette_x_1.aspx',
    'https://www.marmiton.org@192.0.2.1/recettes/recette_x_1.aspx',
    'https://www.marmiton.org/recettes/../admin',
  ])('refuse %s', (texte) => expect(lienMarmiton(texte)).toBeNull());
});

describe('import', () => {
  let dossier: string;
  let app: NestExpressApplication;
  const importer = (lien = LIEN) => request(app.getHttpServer()).post('/api/importation').send({ lien });
  const web = (reponses: Record<string, () => Response>) => {
    const faux = vi.fn(async (url: string) => reponses[url]?.() ?? new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', faux);
    return faux;
  };

  beforeEach(async () => {
    dossier = mkdtempSync(join(tmpdir(), 'recettes-'));
    mkdirSync(join(dossier, 'web'));
    writeFileSync(join(dossier, 'web', 'index.html'), '<base href="/">');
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

  it('lit la recette et sa photo sans rien enregistrer, puis reconnaît un doublon', async () => {
    web({ [LIEN]: () => new Response(page(recette)), [IMAGE]: () => new Response(JPEG) });
    const { body } = await importer().expect(200);
    expect(body).toEqual({
      nom: 'Soupe inventée', portions: 6, rendement: null, source: LIEN, dejaImportee: null, photo: JPEG.toString('base64'),
      ingredients: [{ nom: 'Carottes', quantite: 1, unite: 'kg' }, { nom: 'Sel', quantite: null, unite: null }],
      etapes: ['Couper.', 'Cuire & mixer.'],
    });
    const serveur = app.getHttpServer();
    expect((await request(serveur).get('/api/recettes')).body).toEqual([]);

    const { nom, portions, ingredients, etapes, source } = body;
    const creee = (await request(serveur).post('/api/recettes').send({ nom, portions, ingredients, etapes, source }).expect(201)).body;
    expect(creee.source).toBe(LIEN);
    expect((await importer()).body.dejaImportee).toBe(creee.id);
    const modifiee = await request(serveur).put(`/api/recettes/${creee.id}`).send({ nom, portions, ingredients, etapes, revision: 1, photos: [] }).expect(200);
    expect(modifiee.body.source).toBe(LIEN);
  });

  it('réussit sans la photo', async () => {
    web({ [LIEN]: () => new Response(page(recette)) });
    expect((await importer().expect(200)).body.photo).toBeNull();
  });

  it('ne suit pas une redirection ni une image vers une autre adresse', async () => {
    let faux = web({ [LIEN]: () => new Response(null, { status: 302, headers: { location: 'http://192.0.2.1/admin' } }) });
    await importer().expect(422);
    expect(faux).toHaveBeenCalledTimes(1);
    faux = web({ [LIEN]: () => new Response(page({ ...recette, image: 'http://192.0.2.1/x.jpg' })) });
    await importer().expect(200);
    expect(faux).toHaveBeenCalledTimes(1);
  });

  it('explique chaque échec', async () => {
    expect((await importer('bonjour').expect(400)).body.message).toContain('Collez le lien');
    web({});
    expect((await importer().expect(422)).body.message).toContain('n’existe pas');
    web({ [LIEN]: () => new Response(null, { status: 503 }) });
    expect((await importer().expect(422)).body.message).toContain('pas répondu');
    web({ [LIEN]: () => new Response('<html></html>') });
    expect((await importer().expect(422)).body.message).toContain('Aucune recette');
    web({ [LIEN]: () => new Response(new Uint8Array(6 * 1024 * 1024)) });
    await importer().expect(422);
  });

  it('refuse une source qui n’est pas une adresse https', async () => {
    const corps = { nom: 'X', portions: 1, ingredients: [], etapes: [], source: 'javascript:alert(1)' };
    await request(app.getHttpServer()).post('/api/recettes').send(corps).expect(400);
  });
});
