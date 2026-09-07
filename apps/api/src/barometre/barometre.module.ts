import { Module } from '@nestjs/common';
import { BarometreController } from './barometre.controller.js';
import { BarometreService } from './barometre.service.js';
import { PrixSuggereService } from './prix-suggere.service.js';

@Module({
  controllers: [BarometreController],
  providers: [BarometreService, PrixSuggereService],
  exports: [BarometreService, PrixSuggereService],
})
export class BarometreModule {}
