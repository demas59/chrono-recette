import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BoiteConfirmation } from './commun/confirmation';

@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet, BoiteConfirmation],
  selector: 'app-root',
  template: `
    <header>
      <nav aria-label="Principale">
        <a routerLink="/recettes" routerLinkActive="actif" ariaCurrentWhenActive="page">Recettes</a>
        <a routerLink="/ingredients" routerLinkActive="actif" ariaCurrentWhenActive="page">Ingrédients</a>
      </nav>
    </header>
    <main><router-outlet /></main>
    <app-confirmation />
  `,
  styles: `
    header { border-bottom: 1px solid var(--bordure); background: var(--surface); }
    nav { display: flex; gap: 1.5rem; max-width: 42rem; margin: 0 auto; padding: 0 1rem; }
    a { display: flex; align-items: center; min-height: 3rem; border-bottom: 3px solid transparent; border-top: 3px solid transparent; color: var(--texte-doux); font-weight: 600; text-decoration: none; }
    .actif { border-bottom-color: var(--accent); color: var(--texte); }
    main { max-width: 42rem; margin: 0 auto; padding: 1.25rem 1rem 3rem; }
  `,
})
export class App {}
