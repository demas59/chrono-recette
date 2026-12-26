import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { Valider } from '../commun/valider.js';
import { RecettesService } from './recettes.service.js';
import { recetteACreer, type RecetteACreer, recetteAModifier, type RecetteAModifier } from './schema.js';

@Controller('api/recettes')
export class RecettesController {
  constructor(private readonly recettes: RecettesService) {}

  @Get()
  lister() {
    return this.recettes.lister();
  }

  @Get(':id')
  lire(@Param('id', ParseIntPipe) id: number) {
    return this.recettes.lire(id);
  }

  @Post()
  creer(@Body(new Valider(recetteACreer)) recette: RecetteACreer) {
    return this.recettes.creer(recette);
  }

  @Put(':id')
  modifier(@Param('id', ParseIntPipe) id: number, @Body(new Valider(recetteAModifier)) recette: RecetteAModifier) {
    return this.recettes.modifier(id, recette);
  }

  @Delete(':id')
  @HttpCode(204)
  supprimer(@Param('id', ParseIntPipe) id: number) {
    return this.recettes.supprimer(id);
  }

  @Post(':id/photos')
  ajouterPhoto(@Param('id', ParseIntPipe) id: number, @Body() contenu: unknown) {
    return this.recettes.ajouterPhoto(id, contenu);
  }
}
