import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  EscrowState,
  LocationVenteEscrowState,
  SaleEscrowState,
  arbitrageLocationVenteSchema,
  arbitrageSchema,
  marquerActeNotarieLocationVenteSchema,
  marquerActeNotarieSchema,
  postMediationMessageSchema,
  relancerVersementSchema,
  type ArbitrageInput,
  type ArbitrageLocationVenteInput,
  type MarquerActeNotarieInput,
  type MarquerActeNotarieLocationVenteInput,
  type MediationThread,
  type PostMediationMessageInput,
  type RelancerVersementInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { UserRole } from '@monbail/domain';
import type { RequestUser } from '../common/types/request-user.js';
import { ArbitrageDto } from './dto/escrow.dto.js';
import { ArbitrageLocationVenteDto, MarquerActeNotarieLocationVenteDto } from './dto/location-vente.dto.js';
import { MarquerActeNotarieDto } from './dto/sale-escrow.dto.js';
import {
  EscrowService,
  type EscrowView,
  type PayoutSupervisionLine,
} from './escrow.service.js';
import { LocationVenteEscrowService, type LocationVenteEscrowView } from './location-vente-escrow.service.js';
import { MediationService } from './mediation.service.js';
import { CinetPayTransferClient } from './providers/cinetpay-transfer.client.js';
import { SaleEscrowService, type SaleEscrowView } from './sale-escrow.service.js';

@ApiTags('séquestre')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/escrow')
export class AdminEscrowController {
  constructor(
    private readonly escrow: EscrowService,
    private readonly sales: SaleEscrowService,
    private readonly locationVente: LocationVenteEscrowService,
    private readonly mediation: MediationService,
    private readonly transferClient: CinetPayTransferClient,
  ) {}

  @Get()
  @ApiOperation({ summary: '[Admin] Lister les séquestres de location' })
  list(@Query('state') state?: string): Promise<EscrowView[]> {
    const valide = state && (Object.values(EscrowState) as string[]).includes(state);
    return this.escrow.adminList(valide ? (state as EscrowState) : undefined);
  }

  @Get('ventes')
  @ApiOperation({ summary: '[Admin] Lister les séquestres de vente' })
  ventes(@Query('state') state?: string): Promise<SaleEscrowView[]> {
    const valide = state && (Object.values(SaleEscrowState) as string[]).includes(state);
    return this.sales.adminList(valide ? (state as SaleEscrowState) : undefined);
  }

  @Get('location-vente')
  @ApiOperation({ summary: '[Admin] Lister les séquestres de location-vente' })
  locationVenteList(@Query('state') state?: string): Promise<LocationVenteEscrowView[]> {
    const valide = state && (Object.values(LocationVenteEscrowState) as string[]).includes(state);
    return this.locationVente.adminList(valide ? (state as LocationVenteEscrowState) : undefined);
  }

  @Get('integrite')
  @ApiOperation({ summary: '[Admin] Contrôle d’intégrité du grand livre (Σ débit = Σ crédit)' })
  integrite(): ReturnType<EscrowService['integrite']> {
    return this.escrow.integrite();
  }

  @Post('arbitrer')
  @ApiBody({ type: ArbitrageDto })
  @ApiOperation({ summary: '[Admin] Trancher un litige de séquestre de location' })
  arbitrer(
    @CurrentUser() admin: RequestUser,
    @Body(new ZodValidationPipe(arbitrageSchema)) dto: ArbitrageInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<EscrowView> {
    return this.escrow.arbitrer(admin.id, dto, ctx);
  }

  @Get('litiges/:id/mediation')
  @ApiOperation({ summary: '[Admin] Fil de médiation d’un litige de séquestre' })
  mediationThread(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MediationThread> {
    return this.mediation.thread(admin.id, id, true);
  }

  @Post('litiges/:id/mediation')
  @ApiOperation({ summary: '[Admin] Écrire dans le fil de médiation (en tant que médiateur)' })
  postMediation(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(postMediationMessageSchema)) dto: PostMediationMessageInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<MediationThread> {
    return this.mediation.postMessage(admin.id, id, dto, true, ctx);
  }

  @Get('versements')
  @ApiOperation({
    summary: '[Admin] File des versements sortants en attente ou en échec (à régulariser)',
  })
  versements(): Promise<PayoutSupervisionLine[]> {
    return this.escrow.versementsEnAttente();
  }

  @Post('versements/:paymentId/relancer')
  @ApiOperation({
    summary: '[Admin] Relancer un versement sortant bloqué (numéro / opérateur corrigeables)',
  })
  relancerVersement(
    @CurrentUser() admin: RequestUser,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body(new ZodValidationPipe(relancerVersementSchema)) dto: RelancerVersementInput,
  ): Promise<PayoutSupervisionLine> {
    return this.escrow.relancerVersement(admin.id, paymentId, dto);
  }

  @Get('solde-cinetpay')
  @ApiOperation({ summary: '[Admin] Solde du compte CinetPay Transfer (diagnostic des versements)' })
  async soldeCinetPay(): Promise<
    { configure: false } | { configure: true; amount: number; available: number; currency: string }
  > {
    if (!this.transferClient.estConfigure()) return { configure: false };
    return { configure: true, ...(await this.transferClient.balance()) };
  }

  @Post('relancer-settlement')
  @ApiOperation({ summary: '[Admin] Forcer le règlement des séquestres arrivés à échéance' })
  async relancerSettlement(): Promise<{ ok: true }> {
    await this.escrow.settlementSweep();
    return { ok: true };
  }

  @Post('ventes/acte-notarie')
  @ApiBody({ type: MarquerActeNotarieDto })
  @ApiOperation({ summary: '[Admin] Constater l’acte notarié → libérer le net au vendeur' })
  acteNotarie(
    @CurrentUser() admin: RequestUser,
    @Body(new ZodValidationPipe(marquerActeNotarieSchema)) dto: MarquerActeNotarieInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<SaleEscrowView> {
    return this.sales.marquerActeNotarie(admin.id, dto, ctx);
  }

  @Post('location-vente/acte-notarie')
  @ApiBody({ type: MarquerActeNotarieLocationVenteDto })
  @ApiOperation({
    summary: '[Admin] Constater l’acte notarié d’une location-vente → libérer le crédit-achat au vendeur',
  })
  acteNotarieLocationVente(
    @CurrentUser() admin: RequestUser,
    @Body(new ZodValidationPipe(marquerActeNotarieLocationVenteSchema))
    dto: MarquerActeNotarieLocationVenteInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.marquerActeNotarie(admin.id, dto, ctx);
  }

  @Post('location-vente/arbitrer')
  @ApiBody({ type: ArbitrageLocationVenteDto })
  @ApiOperation({ summary: '[Admin] Trancher un litige de séquestre de location-vente' })
  arbitrerLocationVente(
    @CurrentUser() admin: RequestUser,
    @Body(new ZodValidationPipe(arbitrageLocationVenteSchema)) dto: ArbitrageLocationVenteInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.arbitrer(admin.id, dto, ctx);
  }
}
