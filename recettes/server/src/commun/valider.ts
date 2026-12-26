import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

export class Valider<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T, unknown>) {}

  transform(valeur: unknown): T {
    const resultat = this.schema.safeParse(valeur);
    if (resultat.success) return resultat.data;
    const { path, message } = resultat.error.issues[0];
    throw new BadRequestException(`Donnée refusée (${path.join('.') || 'contenu'}) : ${message}`);
  }
}
