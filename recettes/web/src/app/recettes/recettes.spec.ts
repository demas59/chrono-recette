import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Recette } from '../commun/modeles';
import { DetailRecette } from './detail-recette';
import { FormulaireRecette } from './formulaire-recette';

const crepes: Recette = {
  id: 7, nom: 'Crêpes', portions: 4, revision: 3, source: null, etapes: ['Mélanger.', 'Cuire.'], photos: ['p1'],
  ingredients: [{ nom: 'Farine', quantite: 250, unite: 'g', dePlacard: false }, { nom: 'Sel', quantite: null, unite: null, dePlacard: true }],
};

let http: HttpTestingController;
beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  http = TestBed.inject(HttpTestingController);
  vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
});

const el = (f: ComponentFixture<unknown>, s: string) => f.nativeElement.querySelector(s);
const bouton = (f: ComponentFixture<unknown>, texte: string): HTMLButtonElement =>
  [...f.nativeElement.querySelectorAll('button')].find((b: HTMLButtonElement) => b.textContent!.includes(texte) || b.getAttribute('aria-label') === texte)!;
function saisir(f: ComponentFixture<unknown>, s: string, valeur: string) {
  const champ = el(f, s);
  champ.value = valeur;
  champ.dispatchEvent(new Event(champ.tagName === 'SELECT' ? 'change' : 'input'));
}

describe('Détail', () => {
  it('recalcule les quantités selon les portions', async () => {
    const f = TestBed.createComponent(DetailRecette);
    f.componentRef.setInput('id', '7');
    TestBed.tick();
    http.expectOne('api/recettes/7').flush(crepes);
    http.expectOne('api/menu').flush([]);
    await f.whenStable();
    expect(f.nativeElement.textContent).toContain('250\u00a0g');
    expect(f.nativeElement.textContent).toContain('placard');
    bouton(f, 'Une portion de plus').click();
    bouton(f, 'Une portion de plus').click();
    await f.whenStable();
    expect(f.nativeElement.textContent).toContain('375\u00a0g');
    bouton(f, 'Ajouter au menu').click();
    const ajout = http.expectOne('api/menu/7');
    expect([ajout.request.method, ajout.request.body]).toEqual(['PUT', { portions: 6 }]);
  });
});

describe('Formulaire', () => {
  async function ouvrir(id?: string) {
    const f = TestBed.createComponent(FormulaireRecette);
    f.componentRef.setInput('id', id);
    TestBed.tick();
    http.expectOne('api/ingredients').flush([]);
    if (id) http.expectOne(`api/recettes/${id}`).flush(crepes);
    await f.whenStable();
    return f;
  }

  it('crée une recette en ignorant les lignes vides', async () => {
    const f = await ouvrir();
    saisir(f, '#nom', ' Omelette ');
    saisir(f, '#quantite-0', '1/2');
    saisir(f, '.ligne select', 'l');
    saisir(f, '.ligne .nom', 'Lait');
    bouton(f, 'Ajouter un ingrédient').click();
    await f.whenStable();
    bouton(f, 'Enregistrer').click();
    expect(http.expectOne('api/recettes').request.body).toEqual({
      nom: 'Omelette', portions: 4, ingredients: [{ nom: 'Lait', quantite: 0.5, unite: 'l' }], etapes: [], source: null,
    });
  });

  it('signale les erreurs sans rien envoyer', async () => {
    const f = await ouvrir();
    saisir(f, '#quantite-0', '3');
    bouton(f, 'Enregistrer').click();
    await f.whenStable();
    expect(f.nativeElement.textContent).toContain('Donnez un nom');
    expect(f.nativeElement.textContent).toContain('Quel ingrédient ?');
    http.expectNone('api/recettes');
  });

  it('modifie avec la version lue, l’ordre des étapes et les photos gardées', async () => {
    const f = await ouvrir('7');
    expect(el(f, '#quantite-0').value).toBe('250');
    bouton(f, 'Monter l’étape 2').click();
    bouton(f, 'Retirer cette photo').click();
    await f.whenStable();
    bouton(f, 'Enregistrer').click();
    const { request } = http.expectOne('api/recettes/7');
    expect(request.method).toBe('PUT');
    expect(request.body).toMatchObject({ revision: 3, etapes: ['Cuire.', 'Mélanger.'], photos: [] });
    expect(request.body.ingredients[1]).toEqual({ nom: 'Sel', quantite: null, unite: null });
  });

  it('garde la saisie et explique un conflit', async () => {
    const f = await ouvrir('7');
    saisir(f, '#nom', 'Crêpes maison');
    bouton(f, 'Enregistrer').click();
    http.expectOne('api/recettes/7').flush({ message: 'Modifiée entre-temps.' }, { status: 409, statusText: 'Conflict' });
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    expect(f.nativeElement.textContent).toContain('Modifiée entre-temps.');
    expect(el(f, '#nom').value).toBe('Crêpes maison');
  });

  it('après un échec d’envoi de photo, reprend sans recréer la recette', async () => {
    const f = await ouvrir();
    URL.revokeObjectURL ??= () => {};
    const interne = f.componentInstance as unknown as { nouvelles: { set(p: { blob: Blob; url: string }[]): void } };
    interne.nouvelles.set([{ blob: new Blob(['x']), url: 'blob:test' }]);
    saisir(f, '#nom', 'Crêpes');
    const suite = async () => { await new Promise((r) => setTimeout(r)); await f.whenStable(); };

    bouton(f, 'Enregistrer').click();
    http.expectOne('api/recettes').flush({ ...crepes, photos: [], revision: 1 });
    await suite();
    http.expectOne('api/recettes/7/photos').flush(null, { status: 502, statusText: 'KO' });
    await suite();
    expect(f.nativeElement.textContent).toContain('La recette est enregistrée, mais une photo');

    bouton(f, 'Enregistrer').click();
    const reprise = http.expectOne('api/recettes/7');
    expect(reprise.request.method).toBe('PUT');
    expect(reprise.request.body.revision).toBe(1);
    reprise.flush({ ...crepes, photos: [], revision: 2 });
    await suite();
    http.expectOne('api/recettes/7/photos').flush({ ...crepes, photos: ['p9'], revision: 3 });
    await suite();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/recettes', 7], { replaceUrl: true });
  });

  it('importe un lien, prévient et enregistre avec la source', async () => {
    const f = await ouvrir();
    const source = 'https://www.marmiton.org/recettes/recette_x_1.aspx';
    f.nativeElement.querySelector('#lien').value = source;
    bouton(f, 'Importer').click();
    const demande = http.expectOne('api/importation');
    expect(demande.request.body).toEqual({ lien: source });
    demande.flush({ nom: 'Biscuits', portions: 15, rendement: '15 biscuits', etapes: ['Cuire.'], source, dejaImportee: 7, photo: null, ingredients: [{ nom: 'Beurre', quantite: 1.5, unite: 'cs' }] });
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    expect(el(f, '#nom').value).toBe('Biscuits');
    expect(el(f, '#quantite-0').value).toBe('1,5');
    expect(el(f, '.ligne select').value).toBe('cs');
    expect(f.nativeElement.textContent).toContain('« 15 biscuits »');
    expect(f.nativeElement.textContent).toContain('déjà importé');
    bouton(f, 'Enregistrer').click();
    expect(http.expectOne('api/recettes').request.body).toEqual({
      nom: 'Biscuits', portions: 15, ingredients: [{ nom: 'Beurre', quantite: 1.5, unite: 'cs' }], etapes: ['Cuire.'], source,
    });
  });

  it('garde la saisie quand l’import échoue', async () => {
    const f = await ouvrir();
    el(f, '#lien').value = 'https://exemple.fr';
    bouton(f, 'Importer').click();
    http.expectOne('api/importation').flush({ message: 'Collez le lien d’une recette Marmiton' }, { status: 400, statusText: 'KO' });
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    expect(f.nativeElement.textContent).toContain('d’une recette Marmiton');
    expect(el(f, '#nom').value).toBe('');
  });

  it('ne propose pas l’import sur une recette existante', async () => {
    expect(el(await ouvrir('7'), '#lien')).toBeNull();
  });
});
