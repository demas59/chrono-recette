import { httpResource } from '@angular/common/http';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { messageErreur } from '../commun/erreur';
import { ResumeRecette } from '../commun/modeles';

const simplifier = (texte: string) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

@Component({
  imports: [RouterLink],
  selector: 'app-liste-recettes',
  template: `
    <div class="entete">
      <h1>Recettes</h1>
      <a class="bouton principal" routerLink="/recettes/nouvelle">Nouvelle recette</a>
    </div>
    @if (recettes.error(); as erreur) {
      <p class="erreur" role="alert">{{ message(erreur) }}</p>
      <button type="button" (click)="recettes.reload()">Réessayer</button>
    } @else if (!recettes.hasValue()) {
      <p role="status">Chargement…</p>
    } @else if (!recettes.value().length) {
      <p>Aucune recette pour l'instant. Créez la première avec « Nouvelle recette ».</p>
    } @else {
      <input type="search" aria-label="Chercher une recette" placeholder="Chercher une recette" [value]="recherche()" (input)="recherche.set($any($event.target).value)" />
      <ul>
        @for (recette of trouvees(); track recette.id) {
          <li>
            <a [routerLink]="['/recettes', recette.id]">
              @if (recette.photo) {
                <img [src]="'api/photos/' + recette.photo" alt="" loading="lazy" />
              } @else {
                <span class="sans-photo" aria-hidden="true">{{ recette.nom[0] }}</span>
              }
              <span class="texte"><strong>{{ recette.nom }}</strong><small>{{ recette.portions }} portion{{ recette.portions > 1 ? 's' : '' }}</small></span>
            </a>
          </li>
        } @empty {
          <li class="vide">Aucune recette ne correspond à « {{ recherche() }} ».</li>
        }
      </ul>
    }
  `,
  styles: `
    .entete { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 1rem; }
    ul { margin: 1rem 0 0; padding: 0; list-style: none; }
    li { border-bottom: 1px solid var(--bordure); }
    li a { display: flex; align-items: center; gap: 1rem; padding: 0.75rem 0; color: inherit; text-decoration: none; }
    img, .sans-photo { flex: none; width: 4.5rem; height: 4.5rem; border-radius: 0.5rem; object-fit: cover; }
    .sans-photo { display: grid; place-items: center; background: var(--bordure); color: var(--texte-doux); font-size: 1.75rem; font-weight: 700; text-transform: uppercase; }
    .texte { min-width: 0; overflow-wrap: anywhere; }
    small { display: block; color: var(--texte-doux); }
    .vide { padding: 1rem 0; }
  `,
})
export class ListeRecettes {
  protected readonly recettes = httpResource<ResumeRecette[]>(() => 'api/recettes');
  protected readonly recherche = signal('');
  protected readonly trouvees = computed(() => {
    const cherche = simplifier(this.recherche());
    const toutes = this.recettes.hasValue() ? this.recettes.value() : [];
    return toutes.filter((r) => simplifier(r.nom).includes(cherche));
  });
  protected readonly message = messageErreur;
}
