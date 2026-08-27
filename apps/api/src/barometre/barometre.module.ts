import { Module } from '@nestjs/common';
import { BarometreController } from './barometre.controller.js';
import { BarometreService } from './barometre.service.js';

@Module({
  controllers: [BarometreController],
  providers: [BarometreService],
  exports: [BarometreService],
})
export class BarometreModule {}
