import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ServiceRequestStatus,
  ServiceType,
  UserRole,
  adminServiceProviderUpdateSchema,
  adminServiceRequestUpdateSchema,
  createServiceProviderSchema,
  createServiceRequestSchema,
  rateServiceRequestSchema,
  serviceEstimationInputSchema,
  type AdminServiceProviderUpdateInput,
  type AdminServiceRequestUpdateInput,
  type CreateServiceProviderInput,
  type CreateServiceRequestInput,
  type EstimationServiceView,
  type RateServiceRequestInput,
  type ServiceEstimationInput,
  type ServiceOffre,
  type ServiceProviderPublic,
  type ServiceProviderView,
  type ServiceRequestListItem,
  type ServiceRequestView,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { NonAdminGuard } from '../common/guards/non-admin.guard.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { ServicesService } from './services.service.js';

function enumOrUndefined<T extends Record<string, string>>(
  e: T,
  value: string | undefined,
): T[keyof T] | undefined {
  return value && (Object.values(e) as string[]).includes(value)
    ? (value as T[keyof T])
    : undefined;
}

@ApiTags('services')
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get('offres')
  @Public()
  @ApiOperation({ summary: 'Services proposés (déménagement, ménage)' })
  offres(): ServiceOffre[] {
    return this.services.offres();
  }

  @Get('prestataires')
  @Public()
  @ApiOperation({ summary: 'Prestataires référencés (annuaire public)' })
  prestataires(@Query('type') type?: string): Promise<ServiceProviderPublic[]> {
    return this.services.publicProviders(enumOrUndefined(ServiceType, type));
  }

  @Post('estimation')
  @Public()
  @ApiOperation({ summary: 'Estimation déterministe du coût d’une prestation' })
  estimer(
    @Body(new ZodValidationPipe(serviceEstimationInputSchema)) dto: ServiceEstimationInput,
  ): EstimationServiceView {
    return this.services.estimer(dto);
  }

  @Post('demandes')
  @ApiBearerAuth()
  @UseGuards(NonAdminGuard)
  @ApiOperation({ summary: 'Déposer une demande de service' })
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createServiceRequestSchema)) dto: CreateServiceRequestInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ServiceRequestView> {
    return this.services.create(user.id, dto, ctx);
  }

  @Get('demandes')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mes demandes de service' })
  mine(@CurrentUser() user: RequestUser): Promise<ServiceRequestListItem[]> {
    return this.services.listMine(user.id);
  }

  @Get('demandes/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Une de mes demandes' })
  get(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ServiceRequestView> {
    return this.services.getMine(user.id, id);
  }

  @Post('demandes/:id/annuler')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Annuler une de mes demandes' })
  cancel(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ServiceRequestView> {
    return this.services.cancel(user.id, id);
  }

  @Post('demandes/:id/avis')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Noter une prestation réalisée' })
  rate(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(rateServiceRequestSchema)) dto: RateServiceRequestInput,
  ): Promise<ServiceRequestView> {
    return this.services.rate(user.id, id, dto);
  }
}

@ApiTags('services')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/services')
export class AdminServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get('demandes')
  @ApiOperation({ summary: '[Admin] File des demandes de service' })
  list(
    @Query('status') status?: string,
    @Query('type') type?: string,
  ): Promise<ServiceRequestListItem[]> {
    return this.services.adminList(
      enumOrUndefined(ServiceRequestStatus, status),
      enumOrUndefined(ServiceType, type),
    );
  }

  @Get('demandes/:id')
  @ApiOperation({ summary: '[Admin] Une demande avec les notes internes' })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceRequestView> {
    return this.services.adminGet(id);
  }

  @Post('demandes/:id')
  @ApiOperation({ summary: '[Admin] Qualifier / planifier une demande' })
  update(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(adminServiceRequestUpdateSchema)) dto: AdminServiceRequestUpdateInput,
  ): Promise<ServiceRequestView> {
    return this.services.adminUpdate(admin.id, id, dto);
  }

  @Get('prestataires')
  @ApiOperation({ summary: '[Admin] Tous les prestataires référencés' })
  providers(): Promise<ServiceProviderView[]> {
    return this.services.adminListProviders();
  }

  @Post('prestataires')
  @ApiOperation({ summary: '[Admin] Référencer un prestataire' })
  createProvider(
    @Body(new ZodValidationPipe(createServiceProviderSchema)) dto: CreateServiceProviderInput,
  ): Promise<ServiceProviderView> {
    return this.services.adminCreateProvider(dto);
  }

  @Post('prestataires/:id')
  @ApiOperation({ summary: '[Admin] Modifier un prestataire' })
  updateProvider(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(adminServiceProviderUpdateSchema)) dto: AdminServiceProviderUpdateInput,
  ): Promise<ServiceProviderView> {
    return this.services.adminUpdateProvider(id, dto);
  }
}
