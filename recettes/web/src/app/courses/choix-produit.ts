import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { codeErreur, messageErreur } from '../commun/erreur';
import { ProduitTrouve } from '../commun/modeles';
import { ecrirePrix } from '../commun/quantite';

@Component({
  imports: [RouterLink],
  selector: 'app-choix-produit',
  template: `
    <h1>Produit pour « {{ nom() }} »</h1>
    <p class="note">Votre choix sera retenu pour les prochaines courses.</p>
    <form role="search" (submit)="$event.preventDefault(); terme.set(champ.value.trim())">
      <input #champ type="search" aria-label="Chercher un produit Chronodrive" maxlength="80" [value]="terme()" />
      <button type="submit">Chercher</button>
    </form>
    @if (echec()) { <p class="erreur" role="alert">{{ echec() }}</p> }
    @if (terme().length < 2) {
      <p>Écrivez au moins deux lettres.</p>
    } @else if (produits.error(); as erreur) {
      <p class="erreur" role="alert">{{ message(erreur) }}</p>
      @if (code(erreur) === 'magasin') { <a class="bouton principal" routerLink="/reglages">Choisir mon magasin</a> }
      @else { <button type="button" (click)="produits.reload()">Réessayer</button> }
    } @else if (!produits.hasValue()) {
      <p role="status">Recherche chez Chronodrive…</p>
    } @else {
      <ul>
        @for (p of produits.value(); track p.id) {
          <li>
            <button type="button" [disabled]="occupe() || !p.stock" (click)="choisir(p)">
              @if (p.image) { <img [src]="p.image" alt="" loading="lazy" /> }
              <span><strong>{{ p.nom }}</strong>@if (p.marque) { <span class="marque">{{ p.marque }}</span> }
                <small>{{ p.conditionnement }}@if (p.prix !== null) { · {{ prix(p.prix) }} }@if (!p.stock) { · indisponible }</small></span>
            </button>
          </li>
        } @empty { <li>Aucun produit trouvé. Essayez un mot plus simple.</li> }
      </ul>
    }
    <a class="bouton" routerLink="/courses">Retour à la liste</a>
  `,
  styles: `
    .note { margin: 0.5rem 0 1rem; }
    form { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
    ul { margin: 0 0 1rem; padding: 0; list-style: none; }
    li { border-bottom: 1px solid var(--bordure); }
    li button { justify-content: flex-start; gap: 1rem; width: 100%; padding: 0.75rem 0; border: 0; border-radius: 0; background: none; text-align: left; }
    img { flex: none; width: 4.5rem; height: 4.5rem; border-radius: 0.5rem; background: #fff; object-fit: contain; }
    li span { min-width: 0; overflow-wrap: anywhere; }
    .marque, small { display: block; }
  `,
})
export class ChoixProduit {
  private readonly http = inject(HttpClient);
  private readonly routeur = inject(Router);
  readonly id = input.required<string>();
  readonly nom = input('');
  protected readonly terme = linkedSignal(() => this.nom() ?? '');
  protected readonly produits = httpResource<ProduitTrouve[]>(() =>
    this.terme().length < 2 ? undefined : { url: 'api/chronodrive/produits', params: { terme: this.terme() } },
  );
  protected readonly occupe = signal(false);
  protected readonly echec = signal('');
  protected readonly message = messageErreur;
  protected readonly code = codeErreur;
  protected readonly prix = ecrirePrix;

  protected async choisir({ id: produitId }: ProduitTrouve) {
    this.occupe.set(true);
    this.echec.set('');
    try {
      await firstValueFrom(this.http.put(`api/ingredients/${this.id()}/produit`, { produitId }));
      await this.routeur.navigate(['/courses'], { replaceUrl: true });
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
    } finally {
      this.occupe.set(false);
    }
  }
}
