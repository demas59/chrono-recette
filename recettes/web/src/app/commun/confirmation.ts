import { Component, effect, ElementRef, inject, Injectable, signal, viewChild } from '@angular/core';

interface Demande {
  texte: string;
  action: string;
  refus: string;
  repondre: (reponse: boolean) => void;
}

/** Remplace window.confirm, qu'un cadre intégré peut bloquer. */
@Injectable({ providedIn: 'root' })
export class Confirmation {
  readonly demande = signal<Demande | null>(null);

  demander(texte: string, action: string, refus = 'Annuler'): Promise<boolean> {
    this.demande()?.repondre(false);
    return new Promise((resolve) => {
      this.demande.set({
        texte,
        action,
        refus,
        repondre: (reponse) => {
          this.demande.set(null);
          resolve(reponse);
        },
      });
    });
  }
}

@Component({
  selector: 'app-confirmation',
  template: `
    <dialog #boite aria-labelledby="question" (cancel)="$event.preventDefault(); service.demande()?.repondre(false)">
      @if (service.demande(); as demande) {
        <p id="question">{{ demande.texte }}</p>
        <div class="actions">
          <button type="button" (click)="demande.repondre(false)">{{ demande.refus }}</button>
          <button type="button" class="danger" (click)="demande.repondre(true)">{{ demande.action }}</button>
        </div>
      }
    </dialog>
  `,
  styles: `
    dialog { width: min(24rem, calc(100vw - 2rem)); padding: 1.25rem; border: 1px solid var(--bordure); border-radius: 0.75rem; background: var(--surface); color: var(--texte); }
    dialog::backdrop { background: rgb(0 0 0 / 0.5); }
    .actions { justify-content: flex-end; margin-top: 1.25rem; }
  `,
})
export class BoiteConfirmation {
  protected readonly service = inject(Confirmation);
  private readonly boite = viewChild.required<ElementRef<HTMLDialogElement>>('boite');

  constructor() {
    effect(() => {
      const element = this.boite().nativeElement;
      if (this.service.demande()) {
        if (!element.open) element.showModal();
      } else if (element.open) element.close();
    });
  }
}
