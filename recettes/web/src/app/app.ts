import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterLink, RouterOutlet],
  selector: 'app-root',
  template: `
    <header><a routerLink="/">Recettes</a></header>
    <main><router-outlet /></main>
  `,
  styles: `
    header { padding: 0.75rem 1rem; border-bottom: 1px solid var(--bordure); background: var(--surface); }
    a { display: inline-block; padding: 0.25rem 0; color: var(--accent); font-size: 1.25rem; font-weight: 700; text-decoration: none; }
    main { max-width: 42rem; margin: 0 auto; padding: 1.5rem 1rem; }
  `,
})
export class App {}
