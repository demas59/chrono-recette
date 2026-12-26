import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { Valider } from '../commun/valider.js';
import { ImportationService } from './importation.service.js';

const demande = z.strictObject({ lien: z.string().max(2000) });

@Controller('api/importation')
export class ImportationController {
  constructor(private readonly importation: ImportationService) {}

  @Post()
  @HttpCode(200)
  importer(@Body(new Valider(demande)) { lien }: z.infer<typeof demande>) {
    return this.importation.importer(lien);
  }
}
