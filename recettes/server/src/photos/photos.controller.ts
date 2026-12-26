import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { basename, dirname } from 'node:path';
import { PhotosService } from './photos.service.js';

@Controller('api/photos')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Get(':id')
  async lire(@Param('id') id: string, @Res() res: Response) {
    const chemin = this.photos.chemin(id);
    await new Promise<void>((resolve, reject) => {
      res.sendFile(
        basename(chemin),
        // Une photo ne change jamais : une nouvelle version reçoit un nouvel identifiant.
        { root: dirname(chemin), headers: { 'Cache-Control': 'private, max-age=31536000, immutable' } },
        (erreur) => {
          if (!erreur || res.headersSent) return resolve(); // Envoyée, ou interrompue par le téléphone.
          res.removeHeader('Cache-Control');
          reject(new NotFoundException('Photo introuvable.'));
        },
      );
    });
  }
}
