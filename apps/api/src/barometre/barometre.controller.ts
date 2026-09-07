import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  barometreQuerySchema,
  suggestionPrixQuerySchema,
  type Barometre,
  type BarometreQuery,
  type SuggestionPrixQuery,
  type SuggestionPrixResponse,
} from '@monbail/domain';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { BarometreService } from './barometre.service.js';
import { PrixSuggereService } from './prix-suggere.service.js';

@ApiTags('baromètre')
@Controller('barometre')
export class BarometreController {
  constructor(
    private readonly barometre: BarometreService,
    private readonly prixSuggere: PrixSuggereService,
  ) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Baromètre du marché : loyer / prix au m² par commune et type de bien' })
  consulter(
    @Query(new ZodValidationPipe(barometreQuerySchema)) query: BarometreQuery,
  ): Promise<Barometre> {
    return this.barometre.consulter(query);
  }

  @Get('prix-suggere')
  @Roles(UserRole.PROPRIETAIRE, UserRole.GESTIONNAIRE, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Prix suggéré (loyer / vente) pour un bien, d’après le baromètre — au dépôt d’annonce',
  })
  suggererPrix(
    @Query(new ZodValidationPipe(suggestionPrixQuerySchema)) query: SuggestionPrixQuery,
  ): Promise<SuggestionPrixResponse> {
    return this.prixSuggere.suggerer(query);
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
