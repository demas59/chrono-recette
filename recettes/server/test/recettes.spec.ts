import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { creerApplication } from '../src/application.js';
import { migrer } from '../src/base/base.service.js';
import { migrations } from '../src/base/migrations.js';
import { cleIngredient } from '../src/ingredients/cle.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const crepes = {
  nom: 'Crêpes',
  portions: 4,
  ingredients: [
    { nom: 'Farine', quantite: 250, unite: 'g' },
    { nom: 'Œufs', quantite: 3, unite: 'piece' },
    { nom: 'Sel', quantite: null, unite: null },
  ],
  etapes: ['Mélanger.', 'Laisser reposer.', 'Cuire.'],
};

let dossier: string;
let app: NestExpressApplication;
const api = () => request(app.getHttpServer());
const fichiers = () => readdirSync(join(dossier, 'data', 'photos'));
const creer = async (r: object = crepes) => (await api().post('/api/recettes').send(r).expect(201)).body;
const ajouterPhoto = (id: number, contenu = JPEG) =>
  api().post(`/api/recettes/${id}/photos`).set('Content-Type', 'image/jpeg').send(contenu);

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
  await app.close();
  rmSync(dossier, { recursive: true, force: true });
});

describe('recettes', () => {
  it("crée et relit une recette, dans l'ordre", async () => {
    const { id } = await creer();
    const { body } = await api().get(`/api/recettes/${id}`).expect(200);
    expect(body).toMatchObject({ nom: 'Crêpes', portions: 4, etapes: crepes.etapes, photos: [], revision: 1 });
    expect(body.ingredients).toEqual(crepes.ingredients.map((i) => ({ ...i, dePlacard: false })));
  });

  it('liste par ordre alphabétique français', async () => {
    for (const nom of ['Zeste', 'Éclairs', 'Farci']) await creer({ ...crepes, nom });
    expect((await api().get('/api/recettes')).body.map((r: { nom: string }) => r.nom)).toEqual(['Éclairs', 'Farci', 'Zeste']);
  });

  it('modifie la recette et refuse une version périmée sans rien changer', async () => {
    const { id, revision } = await creer();
    const modifiee = { ...crepes, nom: 'Galettes', etapes: ['Cuire.'], revision, photos: [] };
    await api().put(`/api/recettes/${id}`).send(modifiee).expect(200);
    await api().put(`/api/recettes/${id}`).send({ ...modifiee, nom: 'Écrasée' }).expect(409);
    const { body } = await api().get(`/api/recettes/${id}`);
    expect(body).toMatchObject({ nom: 'Galettes', etapes: ['Cuire.'], revision: 2 });
  });

  it.each([
    ['nom vide', { nom: '  ' }],
    ['portions nulles', { portions: 0 }],
    ['unité inconnue', { ingredients: [{ nom: 'Lait', quantite: 1, unite: 'verre' }] }],
    ['quantité sans unité', { ingredients: [{ nom: 'Lait', quantite: 1, unite: null }] }],
    ['quantité négative', { ingredients: [{ nom: 'Lait', quantite: -1, unite: 'l' }] }],
    ['étape vide', { etapes: [''] }],
    ['champ inconnu', { pirate: 1 }],
  ])('refuse : %s', async (_cas, defaut) => {
    await api().post('/api/recettes').send({ ...crepes, ...defaut }).expect(400);
    expect((await api().get('/api/recettes')).body).toEqual([]);
    expect((await api().get('/api/ingredients')).body).toEqual([]);
  });

  it('répond 404 pour une recette absente', async () => {
    await api().get('/api/recettes/99').expect(404);
    await api().put('/api/recettes/99').send({ ...crepes, revision: 1, photos: [] }).expect(404);
    await api().delete('/api/recettes/99').expect(404);
  });
});

describe('photos', () => {
  it("ajoute, sert, puis retire une photo et son fichier", async () => {
    const { id } = await creer();
    await ajouterPhoto(id).expect(201);
    const { body } = await ajouterPhoto(id).expect(201);
    expect(body.photos).toHaveLength(2);
    expect((await api().get('/api/recettes')).body[0].photo).toBe(body.photos[0]);
    const image = await api().get(`/api/photos/${body.photos[0]}`).expect(200).expect('Content-Type', 'image/jpeg');
    expect(Buffer.compare(image.body, JPEG)).toBe(0);

    await api().put(`/api/recettes/${id}`).send({ ...crepes, revision: body.revision, photos: [body.photos[1]] }).expect(200);
    expect(fichiers()).toEqual([`${body.photos[1]}.jpg`]);
    await api().get(`/api/photos/${body.photos[0]}`).expect(404);
  });

  it('une photo ajoutée entre-temps protège la recette d’un enregistrement périmé', async () => {
    const { id, revision } = await creer();
    await ajouterPhoto(id).expect(201);
    await api().put(`/api/recettes/${id}`).send({ ...crepes, revision, photos: [] }).expect(409);
    expect(fichiers()).toHaveLength(1);
  });

  it('supprime les fichiers avec la recette', async () => {
    const { id } = await creer();
    await ajouterPhoto(id).expect(201);
    await api().delete(`/api/recettes/${id}`).expect(204);
    expect(fichiers()).toEqual([]);
  });

  it("refuse ce qui n'est pas un JPEG, une photo trop lourde, une recette absente et la onzième", async () => {
    const { id } = await creer();
    await ajouterPhoto(id, Buffer.from('<script>')).expect(400);
    await ajouterPhoto(id, Buffer.concat([JPEG, Buffer.alloc(8 * 1024 * 1024)])).expect(413);
    await ajouterPhoto(99).expect(404);
    for (let i = 0; i < 10; i++) await ajouterPhoto(id).expect(201);
    await ajouterPhoto(id).expect(409);
    expect(fichiers()).toHaveLength(10);
  });

  it('ne laisse pas sortir du dossier des photos', async () => {
    await api().get('/api/photos/..%2Frecettes.db').expect(404);
  });
});

describe('ingrédients', () => {
  it('réunit singulier, pluriel, casse et accents', async () => {
    await creer();
    await creer({ ...crepes, ingredients: [{ nom: 'œuf', quantite: 1, unite: 'piece' }, { nom: 'FARINES', quantite: 1, unite: 'kg' }] });
    const { body } = await api().get('/api/ingredients');
    expect(body.map((i: { nom: string; nbRecettes: number }) => [i.nom, i.nbRecettes])).toEqual([['Farine', 2], ['Œufs', 2], ['Sel', 1]]);
  });

  it('garde distincts des ingrédients différents', () => {
    const noms = ['ail', 'riz', 'noix', 'noix de coco', 'pois', 'poire', 'maïs', 'lait', 'laitue', 'thé', 'thym'];
    expect(new Set(noms.map(cleIngredient)).size).toBe(noms.length);
  });

  it('marque un ingrédient de placard, visible dans les recettes', async () => {
    const { id } = await creer();
    const sel = (await api().get('/api/ingredients')).body.find((i: { nom: string }) => i.nom === 'Sel');
    await api().patch(`/api/ingredients/${sel.id}`).send({ dePlacard: true }).expect(204);
    expect((await api().get(`/api/recettes/${id}`)).body.ingredients[2]).toMatchObject({ nom: 'Sel', dePlacard: true });
  });

  it('renomme sans doublon et ne supprime que ce qui est inutilisé', async () => {
    const { id } = await creer();
    const [farine] = (await api().get('/api/ingredients')).body;
    await api().patch(`/api/ingredients/${farine.id}`).send({ nom: 'sels' }).expect(409);
    await api().patch(`/api/ingredients/${farine.id}`).send({ nom: 'Farine T45' }).expect(204);
    await api().delete(`/api/ingredients/${farine.id}`).expect(409);
    await api().delete(`/api/recettes/${id}`).expect(204);
    await api().delete(`/api/ingredients/${farine.id}`).expect(204);
  });
});

it('met à niveau une base de la version 0.1.0 sans perdre sa date', () => {
  const db = new DatabaseSync(':memory:');
  migrer(db, migrations.slice(0, 1));
  const avant = db.prepare('SELECT valeur FROM reglage').get();
  migrer(db);
  expect(db.prepare('SELECT valeur FROM reglage').get()).toEqual(avant);
  expect(db.prepare('SELECT COUNT(*) AS n FROM recette').get()?.n).toBe(0);
});
