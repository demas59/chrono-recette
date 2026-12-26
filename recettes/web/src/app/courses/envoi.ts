import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Confirmation } from '../commun/confirmation';
import { codeErreur, messageErreur } from '../commun/erreur';
import { Preparation, Rapport } from '../commun/modeles';
import { ecrireDate, ecrirePrix } from '../commun/quantite';

@Component({
  imports: [RouterLink],
  selector: 'app-envoi',
  templateUrl: './envoi.html',
  styles: `
    h2 { margin-top: 1.25rem; }
    .note { margin: 0.5rem 0; }
    ol { padding-left: 1.5rem; }
    ul { margin: 0.5rem 0 1rem; padding: 0; list-style: none; }
    li.article { display: flex; align-items: center; gap: 0.75rem; padding: 0.6rem 0; border-bottom: 1px solid var(--bordure); overflow-wrap: anywhere; }
    .article span:not(.nombre) { flex: 1; min-width: 0; }
    .article small { display: block; }
    .article img { flex: none; width: 3rem; height: 3rem; border-radius: 0.4rem; background: #fff; object-fit: contain; }
    .nombre { flex: none; font-weight: 700; font-variant-numeric: tabular-nums; }
    .alerte { margin: 1rem 0; padding: 0.75rem 1rem; border: 2px solid var(--erreur); border-radius: 0.75rem; }
    progress { width: 100%; height: 0.75rem; accent-color: var(--accent); }
    .actions { margin-top: 1.25rem; }
    label { display: block; margin: 1rem 0 0.25rem; font-weight: 600; }
  `,
})
export class Envoi {
  private readonly http = inject(HttpClient);
  private readonly confirmation = inject(Confirmation);
  protected readonly etape = signal<'chargement' | 'magasin' | 'jeton' | 'apercu' | 'envoi' | 'rapport' | 'echec'>('chargement');
  protected readonly preparation = signal<Preparation | null>(null);
  protected readonly rapport = signal<Rapport | null>(null);
  protected readonly occupe = signal(false);
  protected readonly echec = signal('');
  protected readonly prix = ecrirePrix;
  protected readonly date = ecrireDate;

  protected readonly disponibles = computed(() => (this.preparation()?.articles ?? []).filter((a) => a.stock >= a.nombre));
  protected readonly indisponibles = computed(() => (this.preparation()?.articles ?? []).filter((a) => a.stock < a.nombre));
  protected readonly total = computed(() => this.disponibles().reduce((t, a) => t + (a.prix ?? 0) * a.nombre, 0));
  protected readonly ajoutes = computed(() => (this.rapport()?.lignes ?? []).filter((l) => (l.ajoute ?? 0) >= l.demande));
  protected readonly nonAjoutes = computed(() => (this.rapport()?.lignes ?? []).filter((l) => (l.ajoute ?? 0) < l.demande));
  private quitte = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.quitte = true));
    void this.ouvrir();
  }

  private async ouvrir() {
    try {
      const { rapport } = await firstValueFrom(this.http.get<{ rapport: Rapport | null }>('api/envoi'));
      this.rapport.set(rapport);
      if (rapport?.etat === 'encours') return await this.suivre();
      // Un problème signalé reste affiché tant que le foyer n'a pas choisi de continuer.
      if (rapport && (rapport.pertes.length || !rapport.verifie)) return this.etape.set('rapport');
    } catch (erreur) {
      return this.signaler(erreur);
    }
    await this.verifier();
  }

  protected async verifier() {
    this.etape.set('chargement');
    this.echec.set('');
    try {
      this.preparation.set(await firstValueFrom(this.http.get<Preparation>('api/envoi/preparation')));
      this.etape.set('apercu');
    } catch (erreur) {
      this.signaler(erreur);
    }
  }

  protected async connecter(champ: HTMLInputElement) {
    if (!champ.value.trim()) return this.echec.set('Collez d’abord le jeton.');
    this.occupe.set(true);
    this.echec.set('');
    try {
      await firstValueFrom(this.http.put('api/chronodrive/session', { jeton: champ.value }));
      champ.value = '';
      await this.verifier();
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
    } finally {
      this.occupe.set(false);
    }
  }

  protected async envoyer() {
    const p = this.preparation()!;
    if (p.envoyeeLe) {
      const question = 'Cette liste a déjà été envoyée. L’envoyer encore ajoutera les produits une deuxième fois.';
      if (!(await this.confirmation.demander(question, 'Envoyer encore'))) return;
    }
    if (this.occupe()) return;
    this.occupe.set(true);
    this.echec.set('');
    try {
      const { rapport } = await firstValueFrom(this.http.post<{ rapport: Rapport }>('api/envoi', { empreinte: p.empreinte }));
      this.rapport.set(rapport);
      await this.suivre();
    } catch (erreur) {
      this.signaler(erreur);
    } finally {
      this.occupe.set(false);
    }
  }

  /** L'envoi continue sur le serveur même si le téléphone perd la connexion : on suit son rapport. */
  private async suivre() {
    this.etape.set('envoi');
    for (let echecs = 0; !this.quitte; ) {
      await new Promise((r) => setTimeout(r, 700));
      try {
        const { rapport } = await firstValueFrom(this.http.get<{ rapport: Rapport | null }>('api/envoi'));
        echecs = 0;
        if (!rapport) {
          this.echec.set('L’application a redémarré pendant l’envoi. Vérifiez votre panier sur le site Chronodrive avant de recommencer.');
          return this.etape.set('echec');
        }
        this.rapport.set(rapport);
        if (rapport.etat === 'termine') return this.etape.set('rapport');
      } catch (erreur) {
        if (++echecs < 20) continue;
        this.echec.set(`${messageErreur(erreur)} L’envoi a pu se poursuivre : rouvrez cette page pour voir le résultat.`);
        return this.etape.set('echec');
      }
    }
  }

  protected async remettre(produitId: string) {
    this.occupe.set(true);
    this.echec.set('');
    try {
      const { rapport } = await firstValueFrom(this.http.post<{ rapport: Rapport }>('api/envoi/remettre', { produitId }));
      this.rapport.set(rapport);
    } catch (erreur) {
      if (codeErreur(erreur) === 'jeton') this.signaler(erreur);
      else this.echec.set(messageErreur(erreur));
    } finally {
      this.occupe.set(false);
    }
  }

  private signaler(erreur: unknown) {
    const code = codeErreur(erreur);
    if (code === 'magasin' || code === 'jeton') {
      // Première connexion : l'écran suffit, inutile d'afficher une erreur.
      this.echec.set(code === 'jeton' && messageErreur(erreur).includes('refuse') ? messageErreur(erreur) : '');
      return this.etape.set(code);
    }
    this.echec.set(messageErreur(erreur));
    this.etape.set('echec');
  }
}
