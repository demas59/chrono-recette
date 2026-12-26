import express, { type Request, type Response, Router } from 'express';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { lirePrefixe } from '../acces/ingress.js';

const CSP = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://static1.chronodrive.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'", // Ingress affiche l'application dans une page de la même origine.
].join('; ');

/** Sert Angular, en adaptant <base> au chemin Ingress, différent à chaque installation. */
export function interfaceWeb(dossier: string): Router {
  const index = readFileSync(join(dossier, 'index.html'), 'utf8');
  if (!index.includes('<base href="/">')) throw new Error('index.html ne contient pas <base href="/">.');

  const page = (req: Request, res: Response) => {
    res
      .set({ 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP })
      .type('html')
      .send(index.replace('<base href="/">', `<base href="${lirePrefixe(req)}/">`));
  };

  const routeur = Router();
  routeur.get(['/', '/index.html'], page);
  routeur.use(
    express.static(dossier, {
      index: false,
      redirect: false,
      setHeaders: (res, chemin) => {
        const empreinte = /-[A-Z0-9]{8}\.\w+$/.test(chemin);
        res.setHeader('Cache-Control', empreinte ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  routeur.use((req, res, next) => {
    const estPage = req.method === 'GET' && !/^\/api(\/|$)/.test(req.path) && !extname(req.path);
    if (estPage) page(req, res);
    else next();
  });
  return routeur;
}
