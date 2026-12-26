import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, output, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { messageErreur } from '../commun/erreur';
import { SessionChronodrive } from '../commun/modeles';
import { ecrireDate } from '../commun/quantite';

/** Saisie du jeton Chronodrive. Collé sur un appareil, il sert sur tous. */
@Component({
  selector: 'app-connexion',
  template: `
    @if (session.error(); as erreur) {
      <p class="erreur" role="alert">{{ message(erreur) }}</p>
      <button type="button" (click)="session.reload()">Réessayer</button>
    } @else if (!session.hasValue()) {
      <p role="status">Chargement…</p>
    } @else {
      @let s = session.value();
      @if (s.expire) {
        <p role="status">Connecté jusqu'à {{ date(s.expire) }}{{ s.configuration ? ', avec le jeton saisi dans Home Assistant' : !s.personnel ? ', grâce à un membre du foyer' : s.partage ? ', pour tout le foyer' : ', sur tous vos appareils' }}.</p>
        @if (s.personnel) { <button type="button" [disabled]="occupe()" (click)="oublier()">Oublier le jeton</button> }
      }
      @if (s.refus) { <p class="erreur" role="alert">Le jeton saisi dans Home Assistant n'a pas été accepté. {{ s.refus }}</p> }
      @if (!s.personnel) {
        <form (submit)="$event.preventDefault(); connecter(jeton, partage.checked)">
          <label for="jeton">Jeton Chronodrive</label>
          <input #jeton id="jeton" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="10000" />
          <label class="partage"><input #partage type="checkbox" /><span>Utilisable par tout le foyer<small>Chaque compte Home Assistant pourra remplir ce panier.</small></span></label>
          <button type="submit" class="principal" [disabled]="occupe()">Connecter</button>
        </form>
      }
    }
    @if (echec()) { <p class="erreur" role="alert">{{ echec() }}</p> }
  `,
  styles: `
    label { display: block; margin: 0.75rem 0 0.25rem; font-weight: 600; }
    .partage { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; margin-bottom: 0.75rem; font-weight: 400; }
    small { display: block; }
    button { margin-top: 0.25rem; }
  `,
})
export class Connexion {
  private readonly http = inject(HttpClient);
  readonly connecte = output();
  protected readonly session = httpResource<SessionChronodrive>(() => 'api/chronodrive/session');
  protected readonly occupe = signal(false);
  protected readonly echec = signal('');
  protected readonly message = messageErreur;
  protected readonly date = ecrireDate;

  protected async connecter(champ: HTMLInputElement, partage: boolean) {
    if (!champ.value.trim()) return this.echec.set('Collez d’abord le jeton.');
    if (await this.envoyer(this.http.put('api/chronodrive/session', { jeton: champ.value, partage }))) {
      champ.value = '';
      this.connecte.emit();
    }
  }

  protected oublier() {
    return this.envoyer(this.http.delete('api/chronodrive/session'));
  }

  private async envoyer(demande: Observable<unknown>): Promise<boolean> {
    this.occupe.set(true);
    this.echec.set('');
    try {
      await firstValueFrom(demande);
      this.session.reload();
      return true;
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
      return false;
    } finally {
      this.occupe.set(false);
    }
  }
}
