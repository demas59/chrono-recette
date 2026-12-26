import { z } from 'zod';
import { nomIngredient } from '../ingredients/ingredients.controller.js';

export const UNITES = ['g', 'kg', 'ml', 'cl', 'l', 'piece', 'cc', 'cs'] as const;
export const MAX_PHOTOS = 10;

const ligne = z
  .strictObject({
    nom: nomIngredient,
    quantite: z.number().positive().max(100_000).nullable(),
    unite: z.enum(UNITES).nullable(),
  })
  .refine((l) => (l.quantite === null) === (l.unite === null), 'quantité et unité vont ensemble');

const contenu = z.strictObject({
  nom: z.string().trim().min(1).max(120),
  portions: z.int().min(1).max(50),
  ingredients: z.array(ligne).max(100),
  etapes: z.array(z.string().trim().min(1).max(2000)).max(60),
});

export const recetteACreer = contenu.extend({
  /** Page d'origine d'une recette importée. Fixée à la création. */
  source: z.url({ protocol: /^https$/ }).max(500).nullable().default(null),
});

export const recetteAModifier = contenu.extend({
  /** Version lue par le client : évite d'écraser une modification faite entre-temps. */
  revision: z.int(),
  /** Photos conservées ; les autres sont supprimées. */
  photos: z.array(z.string()).max(MAX_PHOTOS),
});

export type ContenuRecette = z.infer<typeof contenu>;
export type RecetteACreer = z.infer<typeof recetteACreer>;
export type RecetteAModifier = z.infer<typeof recetteAModifier>;
