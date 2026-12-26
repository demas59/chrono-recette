import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { Confirmation } from '../commun/confirmation';
import { messageErreur } from '../commun/erreur';
import { ListeCourses, RecetteAuMenu } from '../commun/modeles';

@Component({
  imports: [RouterLink],
  selector: 'app-menu',
  template: `
    <h1>Menu de la semaine</h1>
    @if (echec()) { <p class="erreur" role="alert">{{ echec() }}</p> }
    @if (menu.error(); as erreur) {
      <p class="erreur" role="alert">{{ message(erreur) }}</p>
      <button type="button" (click)="menu.reload()">Réessayer</button>
    } @else if (!menu.hasValue()) {
      <p role="status">Chargement…</p>
    } @else if (!menu.value().length) {
      <p class="vide">Aucune recette au menu. Ouvrez une recette, puis touchez « Ajouter au menu ».</p>
      <a class="bouton principal" routerLink="/recettes">Choisir des recettes</a>
    } @else {
      <ul class="liste">
        @for (r of menu.value(); track r.id) {
          <li>
            <a [routerLink]="['/recettes', r.id]">{{ r.nom }}</a>
            <div class="pas" role="group" [attr.aria-label]="'Portions de ' + r.nom">
              <button type="button" class="icone" aria-label="Une portion de moins" [disabled]="occupe() || r.portions <= 1" (click)="regler(r, r.portions - 1)">−</button>
              <output>{{ r.portions }} portion{{ r.portions > 1 ? 's' : '' }}</output>
              <button type="button" class="icone" aria-label="Une portion de plus" [disabled]="occupe() || r.portions >= 50" (click)="regler(r, r.portions + 1)">+</button>
              <button type="button" class="icone retirer" [attr.aria-label]="'Retirer ' + r.nom + ' du menu'" [disabled]="occupe()" (click)="retirer(r)">✕</button>
            </div>
          </li>
        }
      </ul>
      <div class="actions">
        <button type="button" class="principal" [disabled]="occupe()" (click)="valider()">Préparer la liste de courses</button>
        <button type="button" [disabled]="occupe()" (click)="vider()">Vider le menu</button>
      </div>
    }
  `,
  styles: `
    .vide { margin: 1rem 0; }
    li a { flex: 1 1 10rem; min-width: 0; color: inherit; font-weight: 600; overflow-wrap: anywhere; }
    .retirer { margin-left: 0.5rem; }
    .actions { margin-top: 1.5rem; }
  `,
})
export class Menu {
  private readonly http = inject(HttpClient);
  private readonly routeur = inject(Router);
  private readonly confirmation = inject(Confirmation);
  protected readonly menu = httpResource<RecetteAuMenu[]>(() => 'api/menu');
  protected readonly occupe = signal(false);
  protected readonly echec = signal('');
  protected readonly message = messageErreur;

  protected async regler({ id }: RecetteAuMenu, portions: number) {
    if (await this.envoyer(this.http.put(`api/menu/${id}`, { portions }))) {
      this.menu.update((m) => m?.map((r) => (r.id === id ? { ...r, portions } : r)));
    }
  }

  protected async retirer({ id }: RecetteAuMenu) {
    if (await this.envoyer(this.http.delete(`api/menu/${id}`))) this.menu.update((m) => m?.filter((r) => r.id !== id));
  }

  protected async vider() {
    if (!(await this.confirmation.demander('Retirer toutes les recettes du menu\u00a0? La liste de courses est conservée.', 'Vider'))) return;
    if (await this.envoyer(this.http.delete('api/menu'))) this.menu.set([]);
  }

  protected async valider() {
    let liste: ListeCourses | undefined;
    if (!(await this.envoyer(this.http.get<ListeCourses>('api/liste'), (l) => (liste = l as ListeCourses)))) return;
    // Une liste déjà envoyée a fini son travail : la remplacer ne perd rien.
    if (liste!.lignes.length && !liste!.envoyeeLe) {
      const question = 'Remplacer la liste de courses en cours\u00a0? Vos ajustements seront perdus, pas les produits associés.';
      if (!(await this.confirmation.demander(question, 'Remplacer'))) return;
    }
    if (await this.envoyer(this.http.post('api/liste', {}))) await this.routeur.navigate(['/courses']);
  }

  private async envoyer(demande: Observable<unknown>, suite?: (reponse: unknown) => void): Promise<boolean> {
    this.occupe.set(true);
    this.echec.set('');
    try {
      const reponse = await firstValueFrom(demande);
      suite?.(reponse);
      return true;
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
      return false;
    } finally {
      this.occupe.set(false);
    }
  }
}
