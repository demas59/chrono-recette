import { type DynamicModule, Module } from '@nestjs/common';
import { BaseService } from './base/base.service.js';
import { ChronodriveController } from './chronodrive/chronodrive.controller.js';
import { ClientChronodrive } from './chronodrive/client.js';
import { EnvoiService } from './chronodrive/envoi.service.js';
import { SessionService } from './chronodrive/session.service.js';
import type { Configuration } from './configuration.js';
import { CoursesController } from './courses/courses.controller.js';
import { CoursesService } from './courses/courses.service.js';
import { EtatController } from './etat/etat.controller.js';
import { ImportationController } from './importation/importation.controller.js';
import { ImportationService } from './importation/importation.service.js';
import { IngredientsController } from './ingredients/ingredients.controller.js';
import { IngredientsService } from './ingredients/ingredients.service.js';
import { CONFIGURATION } from './jetons.js';
import { PhotosController } from './photos/photos.controller.js';
import { PhotosService } from './photos/photos.service.js';
import { RecettesController } from './recettes/recettes.controller.js';
import { RecettesService } from './recettes/recettes.service.js';

@Module({})
export class AppModule {
  static avec(configuration: Configuration): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        EtatController,
        RecettesController,
        IngredientsController,
        PhotosController,
        ImportationController,
        CoursesController,
        ChronodriveController,
      ],
      providers: [
        { provide: CONFIGURATION, useValue: configuration },
        BaseService,
        PhotosService,
        IngredientsService,
        RecettesService,
        ImportationService,
        CoursesService,
        ClientChronodrive,
        SessionService,
        EnvoiService,
      ],
    };
  }
}
