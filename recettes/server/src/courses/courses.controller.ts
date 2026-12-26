import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { Valider } from '../commun/valider.js';
import { NOMBRE_MAX } from './conditionnement.js';
import { CoursesService } from './courses.service.js';

const auMenu = z.strictObject({ portions: z.int().min(1).max(50) });
const ligne = z.strictObject({ coche: z.boolean().optional(), nombre: z.int().min(1).max(NOMBRE_MAX).nullable().optional() });

@Controller('api')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get('menu')
  lireMenu() {
    return this.courses.lireMenu();
  }

  @Put('menu/:id')
  @HttpCode(204)
  mettreAuMenu(@Param('id', ParseIntPipe) id: number, @Body(new Valider(auMenu)) { portions }: z.infer<typeof auMenu>) {
    this.courses.mettreAuMenu(id, portions);
  }

  @Delete('menu/:id')
  @HttpCode(204)
  retirerDuMenu(@Param('id', ParseIntPipe) id: number) {
    this.courses.retirerDuMenu(id);
  }

  @Delete('menu')
  @HttpCode(204)
  viderMenu() {
    this.courses.viderMenu();
  }

  @Get('liste')
  lireListe() {
    return this.courses.lireListe();
  }

  @Post('liste')
  creerListe() {
    return this.courses.creerListe();
  }

  @Patch('liste/:id')
  @HttpCode(204)
  modifierLigne(@Param('id', ParseIntPipe) id: number, @Body(new Valider(ligne)) corps: z.infer<typeof ligne>) {
    this.courses.modifierLigne(id, corps);
  }
}
