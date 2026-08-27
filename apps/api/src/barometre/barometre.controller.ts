import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, barometreQuerySchema, type Barometre, type BarometreQuery } from '@monbail/domain';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { BarometreService } from './barometre.service.js';

@ApiTags('baromètre')
@Controller('barometre')
export class BarometreController {
  constructor(private readonly barometre: BarometreService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Baromètre du marché : loyer / prix au m² par commune et type de bien' })
  consulter(
    @Query(new ZodValidationPipe(barometreQuerySchema)) query: BarometreQuery,
  ): Promise<Barometre> {
    return this.barometre.consulter(query);
  }

  @Post('recalculer')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: '[Admin] Recalculer l’agrégat du baromètre maintenant' })
  async recalculer(): Promise<{ cellules: number }> {
    return { cellules: await this.barometre.refresh() };
  }
}
