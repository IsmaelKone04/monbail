import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  agencyOnboardingSchema,
  organisationDecisionSchema,
  type AgencyOnboardingInput,
  type OrganisationDecisionInput,
  type OrganisationSummary,
  type OrganisationView,
} from '@monbail/domain';
import {
  ClientInfoParam,
  type ClientInfo,
} from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { AgencyOnboardingDto, OrganisationDecisionDto } from './dto/organisation.dto.js';
import { OrganisationsService } from './organisations.service.js';

@ApiTags('organisations')
@ApiBearerAuth()
@Controller('organisations')
export class OrganisationsController {
  constructor(private readonly organisations: OrganisationsService) {}

  @Post('onboarding')
  @ApiOperation({ summary: 'Déposer une demande d’agrément d’agence immobilière' })
  @ApiBody({ type: AgencyOnboardingDto })
  onboard(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(agencyOnboardingSchema)) dto: AgencyOnboardingInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<OrganisationView> {
    return this.organisations.onboard(user.id, dto, ctx);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Mon agence (statut d’agrément, documents)' })
  mine(@CurrentUser() user: RequestUser): Promise<OrganisationView> {
    return this.organisations.getForUser(user.id);
  }

  @Get('pending')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Demandes d’agrément en attente' })
  pending(): Promise<OrganisationSummary[]> {
    return this.organisations.listPending();
  }

  @Get(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Détail d’une demande d’agrément' })
  adminGet(@Param('id', ParseUUIDPipe) id: string): Promise<OrganisationView> {
    return this.organisations.adminGet(id);
  }

  @Post(':id/decisions')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Accorder ou refuser un agrément' })
  @ApiBody({ type: OrganisationDecisionDto })
  decide(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(organisationDecisionSchema)) dto: OrganisationDecisionInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<OrganisationView> {
    return this.organisations.decide(admin.id, id, dto, ctx);
  }
}
