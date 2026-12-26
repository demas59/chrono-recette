import { type LigneImportee, lireIngredient } from './lire-ingredient.js';

export interface PageRecette {
  nom: string;
  portions: number;
  /** Rendement tel qu'écrit quand ce n'est pas un nombre de personnes : « 15 crêpes ». */
  rendement: string | null;
  ingredients: LigneImportee[];
  etapes: string[];
  images: string[];
}

type Objet = Record<string, unknown>;
const estObjet = (v: unknown): v is Objet => typeof v === 'object' && v !== null && !Array.isArray(v);
const enListe = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/** Ajouté par Marmiton au titre de chaque recette. */
const SUFFIXE = /\s*:\s*la meilleure recette\s*$/i;

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function nettoyer(valeur: unknown): string {
  if (typeof valeur !== 'string') return '';
  return valeur
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]+));/gi, (tout, dec?: string, hex?: string, nom?: string) => {
      if (nom) return ENTITES[nom.toLowerCase()] ?? tout;
      const code = dec ? Number(dec) : parseInt(hex!, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : tout;
    })
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n\s*/g, '\n')
    .trim();
}

function lireEtapes(valeur: unknown): string[] {
  return enListe(valeur).flatMap((e) => {
    if (typeof e === 'string') return nettoyer(e).split('\n');
    if (!estObjet(e)) return [];
    return e.itemListElement ? lireEtapes(e.itemListElement) : [nettoyer(e.text)];
  });
}

/** Extrait la recette du bloc de données structurées (schema.org) de la page. */
export function lirePage(html: string): PageRecette | null {
  for (const [, json] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let donnees: unknown;
    try {
      donnees = JSON.parse(json);
    } catch {
      continue;
    }
    const recette = enListe(donnees)
      .flatMap((d) => (estObjet(d) && d['@graph'] ? enListe(d['@graph']) : [d]))
      .filter(estObjet)
      .find((d) => enListe(d['@type']).includes('Recipe'));
    const nom = nettoyer(recette?.name).replace(/\n/g, ' ').replace(SUFFIXE, '').slice(0, 120).trim();
    if (!recette || !nom) continue;

    const brut = enListe(recette.recipeYield)[0];
    const rendement = nettoyer(typeof brut === 'number' ? String(brut) : brut);
    const nombre = Number(/\d+/.exec(rendement)?.[0]);
    const portions = nombre >= 1 && nombre <= 50 ? nombre : 4;
    const enPersonnes = nombre === portions && /^\d+(\s*(personnes?|parts?|portions?))?$/i.test(rendement);
    return {
      nom,
      portions,
      rendement: enPersonnes ? null : rendement.slice(0, 80) || null,
      ingredients: enListe(recette.recipeIngredient)
        .map((i) => lireIngredient(nettoyer(i)))
        .filter((i) => i !== null)
        .slice(0, 100),
      etapes: lireEtapes(recette.recipeInstructions)
        .flatMap((e) => e.match(/[\s\S]{1,2000}/g) ?? [])
        .map((e) => e.trim())
        .filter(Boolean)
        .slice(0, 60),
      images: enListe(recette.image)
        .map((i) => (estObjet(i) ? i.url : i))
        .filter((i): i is string => typeof i === 'string'),
    };
  }
  return null;
}
