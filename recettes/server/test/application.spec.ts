import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { creerApplication } from '../src/application.js';
import { migrer } from '../src/base/base.service.js';

const PREFIXE = '/api/hassio_ingress/AbC_d-123';
let dossier: string;
let ouvertes: NestExpressApplication[];

async function demarrer(adresseIngress = '127.0.0.1') {
  const app = await creerApplication(
    { port: 0, dossierDonnees: join(dossier, 'data'), dossierWeb: join(dossier, 'web'), adresseIngress, version: '1.2.3' },
    { logger: false },
  );
  await app.listen(0, '127.0.0.1');
  ouvertes.push(app);
  return app;
}

beforeEach(() => {
  ouvertes = [];
  dossier = mkdtempSync(join(tmpdir(), 'recettes-'));
  mkdirSync(join(dossier, 'web'));
  writeFileSync(join(dossier, 'web', 'index.html'), '<head><base href="/"></head>');
  writeFileSync(join(dossier, 'web', 'main-ABCD1234.js'), '1');
});

afterEach(async () => {
  await Promise.all(ouvertes.map((a) => a.close()));
  rmSync(dossier, { recursive: true, force: true });
});

describe('accès', () => {
  it("refuse tout ce qui ne vient pas d'Ingress, même avec des en-têtes falsifiés", async () => {
    const serveur = (await demarrer('172.30.32.2')).getHttpServer();
    for (const chemin of ['/', '/api/etat', '/main-ABCD1234.js']) {
      await request(serveur).get(chemin).set('X-Forwarded-For', '172.30.32.2').set('X-Remote-User-Id', 'x').expect(403);
    }
  });

  it('laisse la surveillance répondre', async () => {
    const serveur = (await demarrer('172.30.32.2')).getHttpServer();
    await request(serveur).get('/sante').expect(200, { ok: true });
  });
});

describe('état', () => {
  it("donne l'utilisateur Home Assistant, accents compris", async () => {
    const serveur = (await demarrer()).getHttpServer();
    const { body } = await request(serveur)
      .get('/api/etat')
      .set('X-Remote-User-Id', 'u1')
      .set('X-Remote-User-Display-Name', Buffer.from('Zoé').toString('latin1'))
      .expect(200);
    expect(body).toMatchObject({ version: '1.2.3', utilisateur: { id: 'u1', nom: 'Zoé' } });
  });

  it('reste inconnu sans identité', async () => {
    const { body } = await request((await demarrer()).getHttpServer()).get('/api/etat').expect(200);
    expect(body.utilisateur).toBeNull();
  });
});

describe('interface', () => {
  it('adapte la base au chemin Ingress, y compris sur une page interne', async () => {
    const serveur = (await demarrer()).getHttpServer();
    for (const chemin of ['/', '/index.html', '/recettes/12']) {
      const { text } = await request(serveur).get(chemin).set('X-Forwarded-Prefix', PREFIXE).expect(200);
      expect(text).toContain(`<base href="${PREFIXE}/">`);
    }
  });

  it('ignore un préfixe malveillant', async () => {
    const serveur = (await demarrer()).getHttpServer();
    for (const mauvais of ['"><script>', '//pirate.example', 'https://pirate.example']) {
      const { text } = await request(serveur).get('/').set('X-Forwarded-Prefix', mauvais).expect(200);
      expect(text).toContain('<base href="/">');
    }
  });

  it('répond 404 pour un fichier ou une route API inconnus', async () => {
    const serveur = (await demarrer()).getHttpServer();
    await request(serveur).get('/absent.js').expect(404);
    await request(serveur).get('/api/absent').expect(404).expect('Content-Type', /json/);
  });

  it('garde en cache les seuls fichiers à empreinte', async () => {
    const serveur = (await demarrer()).getHttpServer();
    await request(serveur).get('/main-ABCD1234.js').expect('Cache-Control', /immutable/);
    await request(serveur).get('/').expect('Cache-Control', 'no-cache');
  });
});

describe('base de données', () => {
  it('conserve les données après un redémarrage', async () => {
    const premiere = await demarrer();
    const avant = (await request(premiere.getHttpServer()).get('/api/etat')).body.donneesDepuis;
    await premiere.close();
    ouvertes = [];
    await new Promise((r) => setTimeout(r, 1100)); // La date est à la seconde : une base recréée différerait.
    const apres = (await request((await demarrer()).getHttpServer()).get('/api/etat')).body.donneesDepuis;
    expect(avant).toMatch(/^\d{4}-/);
    expect(apres).toBe(avant);
  });

  it('annule entièrement une migration en échec', () => {
    const db = new DatabaseSync(':memory:');
    expect(() => migrer(db, ['CREATE TABLE a (x)', 'CREATE TABLE b (x); ERREUR'])).toThrow();
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((l) => l.name)).toEqual(['a']);
    expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(1);
  });

  it('refuse une base plus récente que le code', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA user_version = 9');
    expect(() => migrer(db)).toThrow(/plus récente/);
  });
});
