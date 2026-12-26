import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { messageErreur } from '../commun/erreur';
import { Reglages } from '../commun/modeles';
import { Connexion } from '../courses/connexion';
import { FAVORI } from './favori';

@Component({
  imports: [Connexion],
  selector: 'app-reglages',
  template: `
    <h1>Réglages</h1>
    <h2>Magasin Chronodrive</h2>
    @if (reglages.error() || magasins.error(); as erreur) {
      <p class="erreur" role="alert">{{ message(erreur) }}</p>
      <button type="button" (click)="reglages.reload(); magasins.reload()">Réessayer</button>
    } @else if (!reglages.hasValue() || !magasins.hasValue()) {
      <p role="status">Chargement…</p>
    } @else {
      @let r = reglages.value();
      @if (!r.modifiable) {
        <p>{{ r.magasin?.nom }}. Seule la personne qui l'a choisi peut en changer.</p>
      } @else {
        @if (!r.magasin) { <p>La première personne qui choisit le magasin sera la seule à pouvoir en changer.</p> }
        <form (submit)="$event.preventDefault(); choisir(choix.value)">
          <select #choix aria-label="Magasin">
            <option value="">Choisir…</option>
            @for (m of magasins.value(); track m.id) { <option [value]="m.id" [selected]="m.id === r.magasin?.id">{{ m.nom }}</option> }
          </select>
          <button type="submit" class="principal" [disabled]="occupe()">Enregistrer</button>
        </form>
      }
      @if (retour()) { <p role="status">{{ retour() }}</p> }
      @if (echec()) { <p class="erreur" role="alert">{{ echec() }}</p> }
    }

    <h2>Connexion à Chronodrive</h2>
    <p>Collez ici un jeton depuis un seul appareil : il servira sur tous ceux où vous utilisez le même compte Home Assistant. Il reste en mémoire deux heures au plus.</p>
    <app-connexion />

    <h2 id="favori">Favori « Copier mon jeton »</h2>
    <p>Il sert à obtenir le jeton. Un seul appareil suffit, par exemple votre ordinateur.</p>
    <ol>
      <li>Copiez le code ci-dessous.</li>
      <li>Dans votre navigateur (pas dans l'application Home Assistant), ajoutez n'importe quelle page aux favoris.</li>
      <li>Modifiez ce favori : nommez-le « Copier mon jeton » et remplacez son adresse par le code.</li>
    </ol>
    <textarea #code readonly rows="4" aria-label="Code du favori" (focus)="code.select()">{{ favori }}</textarea>
    <button type="button" (click)="copier(code)">{{ copie() ? 'Code copié' : 'Copier le code' }}</button>
    <p class="aide">Pour l'utiliser : ouvrez chronodrive.com, puis lancez le favori. Sur Chrome Android, écrivez son nom dans la barre d'adresse et touchez-le dans les suggestions.</p>
    <p class="aide">Ce jeton donne accès à votre compte pendant deux heures au plus : ne le collez que dans cette application.</p>
  `,
  styles: `
    form { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
    ol { padding-left: 1.5rem; }
    textarea { margin-bottom: 0.5rem; font: 0.8rem/1.4 ui-monospace, monospace; }
    .aide { margin-top: 1rem; }
  `,
})
export class PageReglages {
  private readonly http = inject(HttpClient);
  protected readonly reglages = httpResource<Reglages>(() => 'api/reglages');
  protected readonly magasins = httpResource<{ id: string; nom: string }[]>(() => 'api/chronodrive/magasins');
  protected readonly occupe = signal(false);
  protected readonly echec = signal('');
  protected readonly retour = signal('');
  protected readonly copie = signal(false);
  protected readonly favori = FAVORI;
  protected readonly message = messageErreur;

  protected async choisir(magasin: string) {
    this.echec.set('');
    this.retour.set('');
    if (!magasin) return this.echec.set('Choisissez un magasin dans la liste.');
    this.occupe.set(true);
    try {
      await firstValueFrom(this.http.put('api/reglages', { magasin }));
      this.retour.set('Magasin enregistré.');
      this.reglages.reload();
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
    } finally {
      this.occupe.set(false);
    }
  }

  protected async copier(champ: HTMLTextAreaElement) {
    champ.select();
    try {
      await navigator.clipboard.writeText(this.favori);
    } catch {
      // Sans HTTPS, l'API moderne est absente : le texte sélectionné se copie à l'ancienne.
      if (!document.execCommand('copy')) return;
    }
    this.copie.set(true);
  }
}
