import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { z } from 'zod';
import { Valider } from '../commun/valider.js';
import { IngredientsService } from './ingredients.service.js';
import { cleIngredient } from './cle.js';

export const nomIngredient = z
  .string()
  .trim()
  .max(80)
  .refine((nom) => cleIngredient(nom) !== '', 'nom vide');

const modification = z.strictObject({ nom: nomIngredient.optional(), dePlacard: z.boolean().optional(), poidsPiece: z.number().positive().max(50_000).nullable().optional() });

@Controller('api/ingredients')
export class IngredientsController {
  constructor(private readonly ingredients: IngredientsService) {}

  @Get()
  lister() {
    return this.ingredients.lister();
  }

  @Patch(':id')
  @HttpCode(204)
  modifier(@Param('id', ParseIntPipe) id: number, @Body(new Valider(modification)) corps: z.infer<typeof modification>) {
    this.ingredients.modifier(id, corps);
  }

  @Delete(':id')
  @HttpCode(204)
  supprimer(@Param('id', ParseIntPipe) id: number) {
    this.ingredients.supprimer(id);
  }
}
