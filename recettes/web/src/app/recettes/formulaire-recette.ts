import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, afterNextRender, signal, untracked } from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Confirmation } from '../commun/confirmation';
import { messageErreur } from '../commun/erreur';
import { Ingredient, LigneIngredient, Recette, RecetteImportee, Unite } from '../commun/modeles';
import { reduirePhoto } from '../commun/photo';
import { lireQuantite, UNITES } from '../commun/quantite';

const MAX_PHOTOS = 10;

type Ligne = FormGroup<{ quantite: FormControl<string>; unite: FormControl<Unite>; nom: FormControl<string> }>;

/** Une ligne entièrement vide est ignorée ; une quantité sans nom est une erreur. */
function ligneValide(controle: AbstractControl) {
  const { quantite, nom } = controle.getRawValue() as { quantite: string; nom: string };
  if (lireQuantite(quantite) === undefined) return { quantite: true };
  return quantite.trim() && !nom.trim() ? { nom: true } : null;
}

const nonVide = (c: AbstractControl<string>) => (c.value.trim() ? null : { vide: true });

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-formulaire-recette',
  templateUrl: './formulaire-recette.html',
  styleUrl: './formulaire-recette.css',
})
export class FormulaireRecette {
  private readonly http = inject(HttpClient);
  private readonly routeur = inject(Router);
  private readonly confirmation = inject(Confirmation);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injecteur = inject(Injector);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Absent pour une nouvelle recette. */
  readonly id = input<string>();

  protected readonly unites = UNITES;
  protected readonly maxPhotos = MAX_PHOTOS;
  protected readonly message = messageErreur;
  protected readonly origine = httpResource<Recette>(() => (this.id() ? `api/recettes/${encodeURIComponent(this.id()!)}` : undefined));
  protected readonly connus = httpResource<Ingredient[]>(() => 'api/ingredients');
  protected readonly suggestions = computed(() => (this.connus.hasValue() ? this.connus.value() : []));

  /** Dernière version connue du serveur, y compris après un envoi de photo interrompu. */
  private readonly enregistree = signal<Recette | null>(null);
  protected readonly photos = signal<string[]>([]);
  protected readonly nouvelles = signal<{ blob: Blob; url: string }[]>([]);
  protected readonly nbPhotos = computed(() => this.photos().length + this.nouvelles().length);
  protected readonly preparation = signal(false);
  protected readonly envoi = signal(false);
  protected readonly tente = signal(false);
  protected readonly echec = signal('');
  protected readonly echecPhoto = signal('');

  protected readonly importation = signal(false);
  protected readonly echecImport = signal('');
  protected readonly importee = signal<(RecetteImportee & { photoManquante: boolean }) | null>(null);
  /** L'import remplit une recette neuve ; il n'écrase jamais une recette enregistrée. */
  protected readonly importPossible = computed(() => !this.id() && !this.enregistree());

  protected readonly formulaire = this.fb.group({
    nom: ['', [nonVide, Validators.maxLength(120)]],
    portions: [4, [Validators.required, Validators.min(1), Validators.max(50), Validators.pattern(/^\d+$/)]],
    lignes: this.fb.array<Ligne>([]),
    etapes: this.fb.array<FormControl<string>>([]),
  });

  constructor() {
    this.lignes.push(this.creerLigne());
    this.etapes.push(this.creerEtape());
    effect(() => {
      const recette = this.origine.hasValue() ? this.origine.value() : null;
      if (recette && !untracked(this.enregistree)) untracked(() => this.remplir(recette));
    });
    inject(DestroyRef).onDestroy(() => this.nouvelles().forEach((p) => URL.revokeObjectURL(p.url)));
  }

  protected get lignes(): FormArray<Ligne> {
    return this.formulaire.controls.lignes;
  }

  protected get etapes(): FormArray<FormControl<string>> {
    return this.formulaire.controls.etapes;
  }

  peutQuitter(): boolean | Promise<boolean> {
    if (this.envoi()) return false;
    if (!this.formulaire.dirty && !this.nouvelles().length) return true;
    return this.confirmation.demander('Quitter sans enregistrer vos modifications\u00a0?', 'Quitter', 'Rester');
  }

  protected async importer(lien: string) {
    if (this.importation() || this.envoi()) return;
    this.echecImport.set('');
    if (!lien.trim()) return this.echecImport.set('Collez d’abord le lien de la recette.');
    if (
      (this.formulaire.dirty || this.nouvelles().length) &&
      !(await this.confirmation.demander('Remplacer votre saisie par la recette importée\u00a0?', 'Remplacer'))
    ) return;
    this.importation.set(true);
    try {
      const recette = await firstValueFrom(this.http.post<RecetteImportee>('api/importation', { lien }));
      const photo = recette.photo ? await this.preparerPhoto(recette.photo) : null;
      this.nouvelles().forEach((p) => URL.revokeObjectURL(p.url));
      this.nouvelles.set(photo ? [{ blob: photo, url: URL.createObjectURL(photo) }] : []);
      this.remplirChamps(recette);
      this.formulaire.markAsDirty();
      this.tente.set(false);
      this.echec.set('');
      this.importee.set({ ...recette, photoManquante: !photo });
    } catch (erreur) {
      this.echecImport.set(messageErreur(erreur));
    } finally {
      this.importation.set(false);
    }
  }

  protected ajouterLigne() {
    this.lignes.push(this.creerLigne());
    this.focaliser(`#quantite-${this.lignes.length - 1}`);
  }

  protected ligneSuivante(evenement: Event, index: number) {
    evenement.preventDefault(); // Entrée ne doit pas enregistrer la recette.
    if (index === this.lignes.length - 1) this.ajouterLigne();
    else this.focaliser(`#quantite-${index + 1}`);
  }

  protected ajouterEtape() {
    this.etapes.push(this.creerEtape());
    this.focaliser(`#etape-${this.etapes.length - 1}`);
  }

  protected retirer(liste: FormArray, index: number) {
    liste.removeAt(index);
    liste.markAsDirty();
  }

  protected monterEtape(index: number) {
    const etape = this.etapes.at(index);
    this.etapes.removeAt(index);
    this.etapes.insert(index - 1, etape);
    this.etapes.markAsDirty();
  }

  protected async choisirPhotos(champ: HTMLInputElement) {
    const fichiers = [...(champ.files ?? [])];
    champ.value = ''; // Permet de reprendre le même fichier.
    this.echecPhoto.set('');
    this.preparation.set(true);
    // Une à la fois : plusieurs grandes photos satureraient la mémoire du téléphone.
    for (const fichier of fichiers) {
      if (this.nbPhotos() >= MAX_PHOTOS) {
        this.echecPhoto.set(`${MAX_PHOTOS} photos au maximum par recette.`);
        break;
      }
      try {
        const blob = await reduirePhoto(fichier);
        this.nouvelles.update((p) => [...p, { blob, url: URL.createObjectURL(blob) }]);
      } catch {
        this.echecPhoto.set(`« ${fichier.name} » n'est pas une image lisible par ce navigateur.`);
      }
    }
    this.preparation.set(false);
  }

  protected retirerPhoto(id: string) {
    this.photos.update((p) => p.filter((x) => x !== id));
    this.formulaire.markAsDirty();
  }

  protected retirerNouvelle(url: string) {
    URL.revokeObjectURL(url);
    this.nouvelles.update((p) => p.filter((x) => x.url !== url));
  }

  protected async enregistrer() {
    if (this.envoi() || this.preparation() || this.importation()) return;
    this.tente.set(true);
    this.echec.set('');
    if (this.formulaire.invalid) {
      this.focaliser('[aria-invalid="true"]');
      return;
    }
    this.envoi.set(true);
    let recette = this.enregistree();
    try {
      const corps = this.lireSaisie();
      recette = await firstValueFrom(
        recette
          ? this.http.put<Recette>(`api/recettes/${recette.id}`, { ...corps, revision: recette.revision, photos: this.photos() })
          : this.http.post<Recette>('api/recettes', { ...corps, source: this.importee()?.source ?? null }),
      );
      this.retenir(recette);
      this.formulaire.markAsPristine();
      for (const photo of this.nouvelles()) {
        recette = await firstValueFrom(this.http.post<Recette>(`api/recettes/${recette.id}/photos`, photo.blob, { headers: { 'Content-Type': 'image/jpeg' } }));
        this.retenir(recette);
        this.retirerNouvelle(photo.url);
      }
    } catch (erreur) {
      const texteEnregistre = !this.formulaire.dirty && this.nouvelles().length;
      this.echec.set(`${texteEnregistre ? 'La recette est enregistrée, mais une photo n’a pas pu être envoyée. ' : ''}${messageErreur(erreur)}`);
      return;
    } finally {
      this.envoi.set(false);
    }
    await this.routeur.navigate(['/recettes', recette.id], { replaceUrl: true });
  }

  private retenir(recette: Recette) {
    this.enregistree.set(recette);
    this.photos.set(recette.photos);
  }

  private lireSaisie() {
    const { nom, portions, lignes, etapes } = this.formulaire.getRawValue();
    return {
      nom: nom.trim(),
      portions: Number(portions),
      ingredients: lignes
        .filter((l) => l.nom.trim())
        .map((l): LigneIngredient => {
          const quantite = lireQuantite(l.quantite) ?? null;
          return { nom: l.nom.trim(), quantite, unite: quantite === null ? null : l.unite };
        }),
      etapes: etapes.map((e) => e.trim()).filter(Boolean),
    };
  }

  private async preparerPhoto(base64: string): Promise<Blob | null> {
    try {
      return await reduirePhoto(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
    } catch {
      return null;
    }
  }

  private remplir(recette: Recette) {
    this.retenir(recette);
    this.remplirChamps(recette);
  }

  private remplirChamps(recette: Pick<Recette, 'nom' | 'portions' | 'etapes'> & { ingredients: LigneIngredient[] }) {
    this.formulaire.patchValue({ nom: recette.nom, portions: recette.portions });
    this.lignes.clear();
    recette.ingredients.forEach((i) => this.lignes.push(this.creerLigne(i)));
    this.etapes.clear();
    recette.etapes.forEach((e) => this.etapes.push(this.creerEtape(e)));
  }

  private creerLigne(i?: LigneIngredient): Ligne {
    const quantite = i?.quantite == null ? '' : String(Math.round(i.quantite * 1000) / 1000).replace('.', ',');
    return this.fb.group(
      { quantite: [quantite], unite: [i?.unite ?? ('g' as Unite)], nom: [i?.nom ?? '', Validators.maxLength(80)] },
      { validators: ligneValide },
    );
  }

  private creerEtape(texte = '') {
    return this.fb.control(texte, Validators.maxLength(2000));
  }

  private focaliser(selecteur: string) {
    afterNextRender(() => this.element.nativeElement.querySelector<HTMLElement>(selecteur)?.focus(), { injector: this.injecteur });
  }
}
