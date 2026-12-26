import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { messageErreur } from '../commun/erreur';
import { Ingredient } from '../commun/modeles';

@Component({
  selector: 'app-liste-ingredients',
  template: `
    <h1>Ingrédients</h1>
    <p>Cochez ce que vous avez toujours au placard (sel, huile, épices). Ces ingrédients ne seront pas ajoutés d'office aux courses.</p>
    @if (echec()) {
      <p class="erreur" role="alert">{{ echec() }}</p>
    }
    @if (ingredients.error(); as erreur) {
      <p class="erreur" role="alert">{{ message(erreur) }}</p>
      <button type="button" (click)="ingredients.reload()">Réessayer</button>
    } @else if (!ingredients.hasValue()) {
      <p role="status">Chargement…</p>
    } @else {
      <ul>
        @for (i of ingredients.value(); track i.id) {
          <li>
            @if (renomme() === i.id) {
              <form (submit)="$event.preventDefault(); renommer(i, champ.value)">
                <input #champ [value]="i.nom" maxlength="80" [attr.aria-label]="'Nouveau nom de ' + i.nom" />
                <button type="submit" class="principal" [disabled]="occupe()">Valider</button>
                <button type="button" (click)="renomme.set(null)">Annuler</button>
              </form>
            } @else {
              <label>
                <input type="checkbox" #case [checked]="i.dePlacard" [disabled]="occupe()" (change)="placard(i, case)" />
                <span>{{ i.nom }}<small>{{ i.nbRecettes ? i.nbRecettes + ' recette' + (i.nbRecettes > 1 ? 's' : '') : 'inutilisé' }}</small></span>
              </label>
              <button type="button" class="lien" [attr.aria-label]="'Renommer ' + i.nom" (click)="renomme.set(i.id)">Renommer</button>
              @if (!i.nbRecettes) {
                <button type="button" class="lien danger" [disabled]="occupe()" [attr.aria-label]="'Supprimer ' + i.nom" (click)="supprimer(i)">Supprimer</button>
              }
            }
          </li>
        } @empty {
          <li>Les ingrédients de vos recettes apparaîtront ici.</li>
        }
      </ul>
    }
  `,
  styles: `
    ul { margin: 1rem 0 0; padding: 0; list-style: none; }
    li { display: flex; align-items: center; gap: 1rem; min-height: 3.5rem; border-bottom: 1px solid var(--bordure); }
    label { display: flex; flex: 1; align-items: center; gap: 0.75rem; min-width: 0; padding: 0.5rem 0; overflow-wrap: anywhere; }
    input[type='checkbox'] { flex: none; width: 1.5rem; height: 1.5rem; min-height: 0; margin: 0; accent-color: var(--accent); }
    small { display: block; color: var(--texte-doux); }
    form { display: flex; flex: 1; flex-wrap: wrap; gap: 0.5rem; padding: 0.5rem 0; }
    form input { flex: 1 1 10rem; }
  `,
})
export class ListeIngredients {
  private readonly http = inject(HttpClient);
  protected readonly ingredients = httpResource<Ingredient[]>(() => 'api/ingredients');
  protected readonly renomme = signal<number | null>(null);
  protected readonly occupe = signal(false);
  protected readonly echec = signal('');
  protected readonly message = messageErreur;

  protected async placard({ id }: Ingredient, champ: HTMLInputElement) {
    const dePlacard = champ.checked;
    const fait = await this.envoyer(this.http.patch(`api/ingredients/${id}`, { dePlacard }));
    if (fait) this.ingredients.update((liste) => liste?.map((i) => (i.id === id ? { ...i, dePlacard } : i)));
    else champ.checked = !dePlacard; // La case doit refléter ce qui est enregistré.
  }

  protected async renommer({ id }: Ingredient, saisie: string) {
    const nom = saisie.trim();
    if (!nom) return this.echec.set('Le nom ne peut pas être vide.');
    if (await this.envoyer(this.http.patch(`api/ingredients/${id}`, { nom }))) {
      this.renomme.set(null);
      this.ingredients.reload();
    }
  }

  protected async supprimer({ id }: Ingredient) {
    if (await this.envoyer(this.http.delete(`api/ingredients/${id}`))) this.ingredients.reload();
  }

  private async envoyer(demande: Observable<unknown>): Promise<boolean> {
    this.occupe.set(true);
    this.echec.set('');
    try {
      await firstValueFrom(demande);
      return true;
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
      return false;
    } finally {
      this.occupe.set(false);
    }
  }
}
