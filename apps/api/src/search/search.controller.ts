import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  affordabilitySchema,
  budgetAssistantSchema,
  savedSearchSchema,
  savedSearchUpdateSchema,
  type AffordabilityInput,
  type AffordabilityResult,
  type BudgetAssistantInput,
  type BudgetAssistantResult,
  type SavedSearchInput,
  type SavedSearchResults,
  type SavedSearchUpdateInput,
  type SavedSearchView,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { SavedSearchDto, SavedSearchUpdateDto } from './dto/search.dto.js';
import { SearchService } from './search.service.js';

@ApiTags('recherche')
@Controller('recherche')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('assistant-budget')
  @Public()
  @ApiOperation({ summary: 'Correspondances exactes + approchantes (± 10 %) pour un budget' })
  assistantBudget(
    @Query(new ZodValidationPipe(budgetAssistantSchema)) query: BudgetAssistantInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<BudgetAssistantResult> {
    return this.search.assistantBudget(query, ctx);
  }

  @Get('soutenabilite')
  @Public()
  @ApiOperation({ summary: 'Loyer soutenable (règle du tiers) et pertinence d’une colocation' })
  soutenabilite(
    @Query(new ZodValidationPipe(affordabilitySchema)) query: AffordabilityInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<AffordabilityResult> {
    return this.search.soutenabilite(query, ctx);
  }

  @Get('sauvegardees')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mes recherches sauvegardées' })
  listSaved(@CurrentUser() user: RequestUser): Promise<SavedSearchView[]> {
    return this.search.listSaved(user.id);
  }

  @Post('sauvegardees')
  @ApiBearerAuth()
  @ApiBody({ type: SavedSearchDto })
  @ApiOperation({ summary: 'Sauvegarder une recherche (avec alertes optionnelles)' })
  createSaved(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(savedSearchSchema)) dto: SavedSearchInput,
  ): Promise<SavedSearchView> {
    return this.search.createSaved(user.id, dto);
  }

  @Get('sauvegardees/:id/resultats')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Résultats frais d’une recherche sauvegardée (marque les alertes vues)' })
  savedResults(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SavedSearchResults> {
    return this.search.savedResults(user.id, id);
  }

  @Patch('sauvegardees/:id')
  @ApiBearerAuth()
  @ApiBody({ type: SavedSearchUpdateDto })
  @ApiOperation({ summary: 'Renommer une recherche ou (dés)activer ses alertes' })
  updateSaved(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(savedSearchUpdateSchema)) dto: SavedSearchUpdateInput,
  ): Promise<SavedSearchView> {
    return this.search.updateSaved(user.id, id, dto);
  }

  @Delete('sauvegardees/:id')
  @ApiBearerAuth()
  @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une recherche sauvegardée' })
  async deleteSaved(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.search.deleteSaved(user.id, id);
  }

  @Post('alertes/executer')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Forcer un balayage des alertes maintenant' })
  runAlerts(): Promise<{ recherches: number; nouveauxResultats: number; notifications: number }> {
    return this.search.runAlerts();
  }
}
