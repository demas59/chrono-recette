import { type DynamicModule, Module } from '@nestjs/common';
import { BaseService } from './base/base.service.js';
import type { Configuration } from './configuration.js';
import { EtatController } from './etat/etat.controller.js';
import { CONFIGURATION } from './jetons.js';

@Module({})
export class AppModule {
  static avec(configuration: Configuration): DynamicModule {
    return {
      module: AppModule,
      controllers: [EtatController],
      providers: [{ provide: CONFIGURATION, useValue: configuration }, BaseService],
    };
  }
}
