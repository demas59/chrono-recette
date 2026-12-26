import { Controller, Get, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import { lireUtilisateur } from '../acces/ingress.js';
import { BaseService } from '../base/base.service.js';
import type { Configuration } from '../configuration.js';
import { CONFIGURATION } from '../jetons.js';

@Controller('api/etat')
export class EtatController {
  constructor(
    @Inject(CONFIGURATION) private readonly configuration: Configuration,
    private readonly base: BaseService,
  ) {}

  @Get()
  lire(@Req() req: Request) {
    return {
      version: this.configuration.version,
      utilisateur: lireUtilisateur(req),
      donneesDepuis: this.base.lireReglage('creeLe'),
    };
  }
}
