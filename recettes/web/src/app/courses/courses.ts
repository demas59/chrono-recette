import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { messageErreur } from '../commun/erreur';
import { LigneCourses, ListeCourses, Reglages } from '../commun/modeles';
import { ecrireBase, ecrireBesoin, ecrireDate, ecrirePrix, lireQuantite } from '../commun/quantite';

@Component({
  imports: [RouterLink],
  selector: 'app-courses',
  templateUrl: './courses.html',
  styleUrl: './courses.css',
})
export class Courses {
  private readonly http = inject(HttpClient);
  protected readonly liste = httpResource<ListeCourses>(() => 'api/liste');
  protected readonly reglages = httpResource<Reglages>(() => 'api/reglages');
  protected readonly occupe = signal(false);
  protected readonly echec = signal('');
  protected readonly message = messageErreur;
  protected readonly besoin = ecrireBesoin;
  protected readonly base = ecrireBase;
  protected readonly date = ecrireDate;
  protected readonly prix = ecrirePrix;

  protected readonly bilan = computed(() => {
    const cochees = (this.liste.hasValue() ? this.liste.value().lignes : []).filter((l) => l.coche);
    const pretes = cochees.filter((l) => l.calcul?.nombre);
    const total = pretes.reduce((t, l) => t + (l.produit!.prix ?? 0) * l.calcul!.nombre!, 0);
    return { pretes: pretes.length, aCompleter: cochees.length - pretes.length, total };
  });

  protected async cocher(l: LigneCourses, champ: HTMLInputElement) {
    const coche = champ.checked;
    if (!(await this.envoyer(this.http.patch(`api/liste/${l.ingredientId}`, { coche })))) champ.checked = !coche;
  }

  protected regler(l: LigneCourses, nombre: number | null) {
    return this.envoyer(this.http.patch(`api/liste/${l.ingredientId}`, { nombre }));
  }

  protected peser(l: LigneCourses, saisie: string) {
    const poidsPiece = lireQuantite(saisie);
    if (!poidsPiece) return this.echec.set('Indiquez un poids en grammes, par exemple 150.');
    return this.envoyer(this.http.patch(`api/ingredients/${l.ingredientId}`, { poidsPiece }));
  }

  /** Relit la liste après chaque changement : le serveur refait les calculs. */
  private async envoyer(demande: Observable<unknown>): Promise<boolean> {
    this.occupe.set(true);
    this.echec.set('');
    try {
      await firstValueFrom(demande);
      this.liste.set(await firstValueFrom(this.http.get<ListeCourses>('api/liste')));
      return true;
    } catch (erreur) {
      this.echec.set(messageErreur(erreur));
      return false;
    } finally {
      this.occupe.set(false);
    }
  }
}
