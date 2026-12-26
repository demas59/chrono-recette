import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component } from '@angular/core';

interface Etat {
  version: string;
  utilisateur: { id: string; nom: string | null } | null;
  donneesDepuis: string;
}

@Component({
  imports: [DatePipe],
  selector: 'app-accueil',
  template: `
    @if (etat.error()) {
      <h1>Connexion impossible</h1>
      <p class="erreur" role="alert">L'application ne répond pas. Vérifiez qu'elle est démarrée dans Home Assistant.</p>
      <button type="button" (click)="etat.reload()">Réessayer</button>
    } @else if (etat.hasValue()) {
      @let e = etat.value();
      <h1>Bonjour{{ e.utilisateur?.nom ? ' ' + e.utilisateur?.nom : '' }}</h1>
      <p>Aucune recette pour l'instant.</p>
      <dl>
        <div><dt>Compte Home Assistant</dt><dd>{{ e.utilisateur ? 'reconnu' : 'non reconnu' }}</dd></div>
        <div><dt>Données conservées depuis</dt><dd>{{ e.donneesDepuis | date: "d MMMM y 'à' HH:mm" }}</dd></div>
        <div><dt>Version</dt><dd>{{ e.version }}</dd></div>
      </dl>
    } @else {
      <p role="status">Chargement…</p>
    }
  `,
  styles: `
    h1 { font-size: 1.75rem; line-height: 1.2; margin-bottom: 0.25rem; overflow-wrap: anywhere; }
    p { color: var(--texte-doux); }
    .erreur { color: var(--erreur); margin-bottom: 1rem; }
    dl { margin: 2rem 0 0; border-top: 1px solid var(--bordure); }
    dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; padding: 0.75rem 0; border-bottom: 1px solid var(--bordure); }
    dt { color: var(--texte-doux); }
    dd { margin: 0; font-variant-numeric: tabular-nums; }
  `,
})
export class Accueil {
  // URL relative : elle suit <base>, donc le chemin Ingress.
  protected readonly etat = httpResource<Etat>(() => 'api/etat');
}
