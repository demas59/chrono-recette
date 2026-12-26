import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { ingressSeulement } from './acces/ingress.js';
import { AppModule } from './app.module.js';
import type { Configuration } from './configuration.js';
import { interfaceWeb } from './interface/interface-web.js';
import { TAILLE_MAX_PHOTO } from './photos/photos.service.js';

export async function creerApplication(configuration: Configuration, options: { logger?: false } = {}) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.avec(configuration), {
    abortOnError: false,
    bodyParser: false, // Déclaré plus bas, après le filtre d'accès.
    ...options,
  });
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  // Avant le filtre : la surveillance du Supervisor doit toujours obtenir une réponse. N'expose rien.
  app.use('/sante', (_req: Request, res: Response) => res.json({ ok: true }));
  app.use(ingressSeulement(configuration.adresseIngress));
  app.use((_req: Request, res: Response, next: () => void) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    next();
  });
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('raw', { type: 'image/jpeg', limit: TAILLE_MAX_PHOTO });
  app.use(interfaceWeb(configuration.dossierWeb));
  return app;
}
