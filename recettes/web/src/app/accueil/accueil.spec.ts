import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Accueil } from './accueil';

registerLocaleData(localeFr);

describe('Accueil', () => {
  function creer() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: LOCALE_ID, useValue: 'fr' }],
    });
    const fixture = TestBed.createComponent(Accueil);
    TestBed.tick();
    return { fixture, http: TestBed.inject(HttpTestingController), texte: () => fixture.nativeElement.textContent as string };
  }

  it("salue l'utilisateur, avec une URL relative", async () => {
    const { fixture, http, texte } = creer();
    http.expectOne('api/etat').flush({
      version: '0.1.0',
      utilisateur: { id: 'u', nom: 'Zoé' },
      donneesDepuis: '2026-12-26T12:00:00Z',
    });
    await fixture.whenStable();
    expect(texte()).toContain('Bonjour Zoé');
    expect(texte()).toContain('26 décembre 2026');
  });

  it("explique une panne et permet de réessayer", async () => {
    const { fixture, http, texte } = creer();
    http.expectOne('api/etat').flush(null, { status: 502, statusText: 'KO' });
    await fixture.whenStable();
    expect(texte()).toContain('Connexion impossible');
    fixture.nativeElement.querySelector('button').click();
    TestBed.tick();
    http.expectOne('api/etat').flush({ version: '1', utilisateur: null, donneesDepuis: '2026-12-26T12:00:00Z' });
    await fixture.whenStable();
    expect(texte()).toContain('Bonjour');
  });
});
