import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { lireUtilisateur } from '../acces/ingress.js';
import { BaseService } from '../base/base.service.js';
import { Valider } from '../commun/valider.js';
import { CoursesService } from '../courses/courses.service.js';
import { ClientChronodrive, ErreurChronodrive } from './client.js';
import { EnvoiService } from './envoi.service.js';
import { SessionService } from './session.service.js';

const idProduit = z.string().regex(/^\d{1,12}$/);
const choixMagasin = z.strictObject({ magasin: z.string().regex(/^\d{1,8}$/) });
const choixProduit = z.strictObject({ produitId: idProduit });
const jetonSaisi = z.strictObject({ jeton: z.string().max(10_000), partage: z.boolean().default(false) });
const envoi = z.strictObject({ empreinte: z.string().max(10_000) });
const recherche = z.string().trim().min(2).max(80);

function exigerUtilisateur(req: Request): string {
  const utilisateur = lireUtilisateur(req);
  if (!utilisateur) throw new ForbiddenException('Home Assistant n’a pas indiqué qui vous êtes.');
  return utilisateur.id;
}

@Controller('api')
export class ChronodriveController {
  constructor(
    private readonly base: BaseService,
    private readonly client: ClientChronodrive,
    private readonly courses: CoursesService,
    private readonly envois: EnvoiService,
    private readonly sessions: SessionService,
  ) {}

  @Get('reglages')
  async lireReglages(@Req() req: Request) {
    const responsable = this.base.lireReglage('responsable');
    const magasin = this.base.lireReglage('magasin');
    return {
      magasin: magasin ? { id: magasin, nom: this.base.lireReglage('magasinNom') ?? magasin } : null,
      modifiable: !responsable || responsable === lireUtilisateur(req)?.id,
    };
  }

  @Get('chronodrive/magasins')
  listerMagasins() {
    return this.client.listerMagasins();
  }

  /** La première personne à choisir le magasin devient seule à pouvoir en changer. */
  @Put('reglages')
  @HttpCode(204)
  async choisirMagasin(@Req() req: Request, @Body(new Valider(choixMagasin)) { magasin }: z.infer<typeof choixMagasin>) {
    const utilisateur = exigerUtilisateur(req);
    const choisi = (await this.client.listerMagasins()).find((m) => m.id === magasin);
    if (!choisi) throw new ErreurChronodrive('Ce magasin n’existe pas chez Chronodrive.', 'magasin');
    this.base.transaction(() => {
      const responsable = this.base.lireReglage('responsable');
      if (responsable && responsable !== utilisateur) {
        throw new ForbiddenException('Seule la personne qui a réglé l’application peut changer de magasin.');
      }
      this.base.ecrireReglage('responsable', utilisateur);
      this.base.ecrireReglage('magasin', choisi.id);
      this.base.ecrireReglage('magasinNom', choisi.nom);
    });
  }

  @Get('chronodrive/produits')
  chercher(@Query('terme', new Valider(recherche)) terme: string) {
    return this.client.chercher(terme, this.sessions.magasin());
  }

  @Put('ingredients/:id/produit')
  @HttpCode(204)
  async associer(@Param('id', ParseIntPipe) id: number, @Body(new Valider(choixProduit)) { produitId }: z.infer<typeof choixProduit>) {
    const produit = await this.client.lireProduit(produitId, this.sessions.magasin());
    if (!produit) throw new ErreurChronodrive('Ce produit n’existe plus dans votre magasin.', 'introuvable');
    this.courses.associer(id, produit);
  }

  @Delete('ingredients/:id/produit')
  @HttpCode(204)
  dissocier(@Param('id', ParseIntPipe) id: number) {
    this.courses.dissocier(id);
  }

  @Get('chronodrive/session')
  lireSession(@Req() req: Request) {
    return this.sessions.etat(exigerUtilisateur(req));
  }

  @Put('chronodrive/session')
  ouvrirSession(@Req() req: Request, @Body(new Valider(jetonSaisi)) { jeton, partage }: z.infer<typeof jetonSaisi>) {
    return this.sessions.ouvrir(exigerUtilisateur(req), jeton, partage);
  }

  @Delete('chronodrive/session')
  @HttpCode(204)
  fermerSession(@Req() req: Request) {
    this.sessions.fermer(exigerUtilisateur(req));
  }

  @Get('envoi/preparation')
  preparer(@Req() req: Request) {
    return this.envois.preparer(exigerUtilisateur(req));
  }

  @Get('envoi')
  rapport(@Req() req: Request) {
    return { rapport: this.envois.rapport(exigerUtilisateur(req)) };
  }

  @Post('envoi')
  @HttpCode(202)
  envoyer(@Req() req: Request, @Body(new Valider(envoi)) { empreinte }: z.infer<typeof envoi>) {
    return { rapport: this.envois.demarrer(exigerUtilisateur(req), empreinte) };
  }

  @Post('envoi/remettre')
  @HttpCode(200)
  async remettre(@Req() req: Request, @Body(new Valider(choixProduit)) { produitId }: z.infer<typeof choixProduit>) {
    return { rapport: await this.envois.remettre(exigerUtilisateur(req), produitId) };
  }
}
