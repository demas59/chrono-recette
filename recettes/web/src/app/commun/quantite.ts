import { Unite } from './modeles';

export const UNITES: { valeur: Unite; choix: string; affichage: string }[] = [
  { valeur: 'piece', choix: 'pièce(s)', affichage: '' },
  { valeur: 'g', choix: 'g', affichage: 'g' },
  { valeur: 'kg', choix: 'kg', affichage: 'kg' },
  { valeur: 'ml', choix: 'ml', affichage: 'ml' },
  { valeur: 'cl', choix: 'cl', affichage: 'cl' },
  { valeur: 'l', choix: 'l', affichage: 'l' },
  { valeur: 'cc', choix: 'c. à café', affichage: 'c. à café' },
  { valeur: 'cs', choix: 'c. à soupe', affichage: 'c. à soupe' },
];

/** « 1,5 », « 1.5 », « 1/2 » ou « 1 1/2 ». Vide : null. Illisible : undefined. */
export function lireQuantite(saisie: string): number | null | undefined {
  const texte = saisie.trim().replace(',', '.');
  if (!texte) return null;
  const morceaux = /^(?:(\d+(?:\.\d+)?)|(?:(\d+)\s+)?(\d+)\/(\d+))$/.exec(texte);
  if (!morceaux) return undefined;
  const [, decimal, entier = '0', haut, bas] = morceaux;
  const valeur = decimal ? Number(decimal) : Number(entier) + Number(haut) / Number(bas);
  return valeur > 0 && valeur <= 100_000 ? valeur : undefined;
}

const format = new Intl.NumberFormat('fr', { maximumFractionDigits: 2 });

export function ecrireQuantite(quantite: number | null, unite: Unite | null): string {
  if (quantite === null) return '';
  // Une quantité minuscule ne doit pas s'afficher « 0 ».
  const nombre = format.format(Math.max(quantite, 0.01));
  const affichage = UNITES.find((u) => u.valeur === unite)?.affichage;
  return affichage ? `${nombre}\u00a0${affichage}` : nombre;
}
