import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Confirmation } from '../commun/confirmation';
import { messageErreur } from '../commun/erreur';
import { Recette, RecetteAuMenu } from '../commun/modeles';
import { ecrireQuantite } from '../commun/quantite';

@Component({
  imports: [RouterLink],
  selector: 'app-detail-recette',
  template: `
    @if (recette.error(); as erreur) {
      <p class="erreur" role="alert">{{ message(erreur) }}</p>
      <a class="bouton" routerLink="/recettes">Toutes les recettes</a>
    } @else if (!recette.hasValue()) {
      <p role="status">Chargement…</p>
    } @else {
      @let r = recette.value();
      <h1>{{ r.nom }}</h1>
      @if (r.photos.length) {
        <div class="photos" [class.une]="r.photos.length === 1" tabindex="0" role="group" aria-label="Photos de la recette">
          @for (photo of r.photos; track photo) {
            <img [src]="'api/photos/' + photo" [alt]="r.nom + ', photo ' + ($index + 1)" />
          }
        </div>
      }
      <h2>Ingrédients</h2>
      <div class="portions" role="group" aria-label="Portions">
        <button type="button" aria-label="Une portion de moins" [disabled]="portions() <= 1" (click)="portions.set(portions() - 1)">−</button>
        <output>{{ portions() }} portion{{ portions() > 1 ? 's' : '' }}</output>
        <button type="button" aria-label="Une portion de plus" [disabled]="portions() >= 50" (click)="portions.set(portions() + 1)">+</button>
      </div>
      @if (portions() !== r.portions) {
        <p class="note">Quantités recalculées. La recette est écrite pour {{ r.portions }}. <button type="button" class="lien" (click)="portions.set(r.portions)">Revenir à {{ r.portions }}</button></p>
      }
      <div class="menu">
        @if (auMenu(); as m) {
          <p>Au menu pour {{ m.portions }} portion{{ m.portions > 1 ? 's' : '' }}. <a routerLink="/menu">Voir le menu</a></p>
        }
        @if (auMenu()?.portions !== portions()) {
          <button type="button" class="principal" [disabled]="ajout() || !menu.hasValue()" (click)="ajouterAuMenu(r)">{{ auMenu() ? 'Mettre à jour' : 'Ajouter au menu' }} ({{ portions() }} portion{{ portions() > 1 ? 's' : '' }})</button>
        }
      </div>
      <ul class="ingredients">
        @for (ligne of lignes(); track $index) {
          <li><span class="quantite">{{ ligne.quantite }}</span><span>{{ ligne.nom }}@if (ligne.dePlacard) { <small>placard</small> }</span></li>
        } @empty {
          <li>Aucun ingrédient.</li>
        }
      </ul>
      <h2>Préparation</h2>
      <ol>
        @for (etape of r.etapes; track $index) {
          <li>{{ etape }}</li>
        }
      </ol>
      @if (!r.etapes.length) {
        <p>Aucune étape.</p>
      }
      @if (r.source) {
        <p class="origine"><a [href]="r.source" target="_blank" rel="noopener noreferrer">Voir la recette d'origine sur Marmiton</a></p>
      }
      @if (echec()) {
        <p class="erreur" role="alert">{{ echec() }}</p>
      }
      <div class="actions">
        <a class="bouton" [routerLink]="['/recettes', r.id, 'modifier']">Modifier</a>
        <button type="button" class="danger" [disabled]="suppression()" (click)="supprimer(r)">Supprimer</button>
      </div>
    }
  `,
  styles: `
    .photos { display: flex; gap: 0.5rem; margin: 1rem -1rem 0; padding: 0 1rem; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding: 0 1rem; }
    .photos img { flex: 0 0 85%; width: 85%; aspect-ratio: 4 / 3; border-radius: 0.75rem; object-fit: cover; scroll-snap-align: start; }
    .une img { flex-basis: 100%; }
    .portions { display: flex; align-items: center; gap: 0.75rem; }
    .portions button { width: 2.75rem; padding: 0; font-size: 1.25rem; }
    output { min-width: 6.5rem; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
    .menu { margin-top: 0.75rem; }
    .menu a { color: inherit; }
    .menu button { margin-top: 0.25rem; }
    .note { margin-top: 0.5rem; font-size: 0.9rem; }
    .ingredients { margin: 0.75rem 0 0; padding: 0; list-style: none; }
    .ingredients li { display: flex; gap: 1rem; padding: 0.6rem 0; border-bottom: 1px solid var(--bordure); overflow-wrap: anywhere; }
    .quantite { flex: 0 0 7rem; font-weight: 600; font-variant-numeric: tabular-nums; }
    small { margin-left: 0.4rem; padding: 0.1rem 0.45rem; border: 1px solid var(--bordure); border-radius: 1rem; color: var(--texte-doux); }
    ol { margin: 0; padding-left: 1.75rem; }
    ol li { padding: 0.4rem 0 0.4rem 0.25rem; white-space: pre-line; overflow-wrap: anywhere; }
    ol li::marker { color: var(--accent); font-weight: 700; }
    .origine { margin-top: 1.5rem; }
    .origine a { color: inherit; }
    .actions { margin-top: 2rem; }
  `,
})
export class DetailRecette {
  private readonly http = inject(HttpClient);
  private readonly routeur = inject(Router);
  private readonly confirmation = inject(Confirmation);
  readonly id = input.required<string>();

  protected readonly recette = httpResource<Recette>(() => `api/recettes/${encodeURIComponent(this.id())}`);
  protected readonly portions = linkedSignal(() => (this.recette.hasValue() ? this.recette.value().portions : 1));
  protected readonly lignes = computed(() => {
    if (!this.recette.hasValue()) return [];
    const { ingredients, portions } = this.recette.value();
    const facteur = this.portions() / portions;
    return ingredients.map((i) => ({
      nom: i.nom,
      dePlacard: i.dePlacard,
      quantite: ecrireQuantite(i.quantite === null ? null : i.quantite * facteur, i.unite),
    }));
  });
  protected readonly menu = httpResource<RecetteAuMenu[]>(() => 'api/menu');
  protected readonly auMenu = computed(() => (this.menu.hasValue() ? this.menu.value().find((m) => m.id === Number(this.id())) : undefined));
  protected readonly ajout = signal(false);
  protected readonly suppression = signal(false);
  protected readonly echec = signal('');
  protected readonly message = messageErreur;

  protected async ajouterAuMenu({ id }: Recette) {
    this.ajout.set(true);
    this.echec.set('');
    try {
      await firstValueFrom(this.http.put(`api/menu/${id}`, { portions: this.portions() }));
      this.menu.reload();
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
    } finally {
      this.ajout.set(false);
    }
  }

  protected async supprimer({ id, nom }: Recette) {
    if (!(await this.confirmation.demander(`Supprimer « ${nom} » et ses photos\u00a0? Cette action est définitive.`, 'Supprimer'))) return;
    this.suppression.set(true);
    this.echec.set('');
    try {
      await firstValueFrom(this.http.delete(`api/recettes/${id}`));
      await this.routeur.navigate(['/recettes'], { replaceUrl: true });
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
    } finally {
      this.suppression.set(false);
    }
  }
}
