import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Confirmation } from '../commun/confirmation';
import { Preparation, Rapport } from '../commun/modeles';
import { ecrireBesoin } from '../commun/quantite';
import { FAVORI } from '../reglages/favori';
import { Courses } from './courses';
import { Envoi } from './envoi';

let http: HttpTestingController;
beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  http = TestBed.inject(HttpTestingController);
});
const texte = (f: ComponentFixture<unknown>) => (f.nativeElement.textContent as string).replace(/\s+/g, ' ');
const bouton = (f: ComponentFixture<unknown>, t: string): HTMLButtonElement =>
  [...f.nativeElement.querySelectorAll('button')].find((b: HTMLButtonElement) => b.textContent!.includes(t) || b.getAttribute('aria-label') === t)!;
const suite = async (f: ComponentFixture<unknown>, ms = 0) => {
  await new Promise((r) => setTimeout(r, ms));
  await f.whenStable();
};
const produit = { id: '1', nom: 'Farine T45', marque: 'M', conditionnement: '500 g', unite: 'g', contenu: 500, prix: 1, image: null };
const ligne = { ingredientId: 3, nom: 'Farine', dePlacard: false, coche: true, besoin: { g: 700, ml: 0, pieces: 0 }, poidsPiece: null, nombreManuel: null, produit, calcul: { nombre: 2, surplus: 300, unite: 'g', approximatif: false } };
const liste = { creeeLe: 'x', envoyeeLe: null, menuModifie: false, lignes: [ligne, { ...ligne, ingredientId: 4, nom: 'Sel', coche: false }, { ...ligne, ingredientId: 5, nom: 'Lait', produit: null, calcul: null }] };

it('écrit les besoins dans l’unité lisible', () => {
  expect(ecrireBesoin({ g: 1200, ml: 80, pieces: 2 })).toBe('1,2\u00a0kg + 80\u00a0ml + 2\u00a0pièces');
  expect(ecrireBesoin({ g: 0, ml: 0, pieces: 0 })).toBe('');
});

it('montre le nombre, le surplus et ce qui reste à compléter', async () => {
  const f = TestBed.createComponent(Courses);
  TestBed.tick();
  http.expectOne('api/liste').flush(liste);
  http.expectOne('api/reglages').flush({ magasin: null, modifiable: true });
  await suite(f);
  expect(texte(f)).toContain('300 g en plus');
  expect(texte(f)).toContain('1 produit prêt, environ 2,00 €');
  expect(texte(f)).toContain('1 à compléter');
  bouton(f, 'Un de plus').click();
  const demande = http.expectOne('api/liste/3');
  expect(demande.request.body).toEqual({ nombre: 3 });
  demande.flush(null);
  await suite(f);
  http.expectOne('api/liste').flush(liste);
});

describe('Envoi', () => {
  const article = { produitId: '1', nom: 'Farine', nombre: 2, image: null, prix: 1, stock: 9, dejaPresent: 1 };
  const preparation: Preparation = { empreinte: 'e', envoyeeLe: null, produitsAuPanier: 3, articles: [article, { ...article, produitId: '2', nom: 'Beurre', stock: 0 }], aCompleter: ['Lait'] };
  const rapport: Rapport = { etat: 'termine', fait: 1, total: 1, verifie: true, message: null, lignes: [{ produitId: '1', nom: 'Farine', demande: 2, ajoute: 2, raison: null }], pertes: [] };
  async function ouvrir(p: Preparation) {
    const f = TestBed.createComponent(Envoi);
    http.expectOne('api/envoi').flush({ rapport: null });
    await suite(f);
    http.expectOne('api/envoi/preparation').flush(p);
    await suite(f);
    return f;
  }

  it('montre l’aperçu, n’envoie qu’au clic, puis signale les pertes', async () => {
    const f = await ouvrir(preparation);
    expect(texte(f)).toContain('Déjà dans le panier : 1. Il y en aura 3.');
    expect(texte(f)).toContain('Indisponibles');
    expect(texte(f)).toContain('non envoyés : Lait');
    bouton(f, 'Ajouter 1 produit').click();
    const envoi = http.expectOne({ method: 'POST', url: 'api/envoi' });
    expect(envoi.request.body).toEqual({ empreinte: 'e' });
    envoi.flush({ rapport: { ...rapport, etat: 'encours', fait: 0 } });
    await suite(f, 750);
    http.expectOne('api/envoi').flush({ rapport: { ...rapport, pertes: [{ id: '9', nom: 'Café', avant: 2, apres: 0 }] } });
    await suite(f);
    expect(texte(f)).toContain('Des articles manquent');
    expect(texte(f)).not.toContain('toujours là');
    bouton(f, 'Remettre').click();
    const remise = http.expectOne('api/envoi/remettre');
    expect(remise.request.body).toEqual({ produitId: '9' });
    remise.flush({ rapport });
    await suite(f);
    expect(texte(f)).toContain('toujours là');
  });

  it('demande confirmation avant un second envoi', async () => {
    const f = await ouvrir({ ...preparation, envoyeeLe: '2026-12-26T10:00:00Z' });
    vi.spyOn(TestBed.inject(Confirmation), 'demander').mockResolvedValue(false);
    bouton(f, 'Ajouter 1 produit').click();
    await suite(f);
    http.expectNone({ method: 'POST', url: 'api/envoi' });
  });

  it('demande le jeton quand il manque', async () => {
    const f = TestBed.createComponent(Envoi);
    http.expectOne('api/envoi').flush({ rapport: null });
    await suite(f);
    http.expectOne('api/envoi/preparation').flush({ message: 'x', code: 'jeton' }, { status: 422, statusText: 'KO' });
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
    http.expectOne('api/chronodrive/session').flush({ expire: null, partage: false, personnel: false, configuration: false, refus: 'Ce jeton a expiré.' });
    await suite(f);
    const champ = f.nativeElement.querySelector('#jeton');
    expect(champ.type).toBe('password');
    expect(texte(f)).toContain('Ce jeton a expiré.');
    champ.value = 'a.b.c';
    bouton(f, 'Connecter').click();
    const envoi = http.expectOne({ method: 'PUT', url: 'api/chronodrive/session' });
    expect(envoi.request.body).toEqual({ jeton: 'a.b.c', partage: false });
    envoi.flush({});
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
    http.expectOne('api/envoi/preparation').flush(preparation);
    await suite(f);
    expect(texte(f)).toContain('Rien n\'est encore envoyé');
  });
});

it('fournit un favori valide, sur une seule ligne', () => {
  expect(FAVORI).not.toMatch(/[\n%#]/);
  expect(() => new Function(FAVORI.replace('javascript:', 'return '))).not.toThrow();
});
