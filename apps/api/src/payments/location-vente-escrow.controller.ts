import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  annulerLocationVenteSchema,
  confirmEntreeLocationVenteSchema,
  constaterOptionExpireeSchema,
  fundLocationVenteEscrowSchema,
  leverOptionSchema,
  openLitigeLocationVenteSchema,
  openLocationVenteEscrowSchema,
  payerEcheanceLocationVenteSchema,
  postMediationMessageSchema,
  type AnnulerLocationVenteInput,
  type ConfirmEntreeLocationVenteInput,
  type ConstaterOptionExpireeInput,
  type FundLocationVenteEscrowInput,
  type LeverOptionInput,
  type MediationThread,
  type OpenLitigeLocationVenteInput,
  type OpenLocationVenteEscrowInput,
  type PayerEcheanceLocationVenteInput,
  type PostMediationMessageInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { NonAdminGuard } from '../common/guards/non-admin.guard.js';
import { RequireKyc } from '../common/decorators/require-kyc.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import {
  AnnulerLocationVenteDto,
  ConfirmEntreeLocationVenteDto,
  ConstaterOptionExpireeDto,
  FundLocationVenteEscrowDto,
  LeverOptionDto,
  OpenLitigeLocationVenteDto,
  OpenLocationVenteEscrowDto,
  PayerEcheanceLocationVenteDto,
} from './dto/location-vente.dto.js';
import { LocationVenteEscrowService, type LocationVenteEscrowView } from './location-vente-escrow.service.js';
import { MediationService } from './mediation.service.js';

@ApiTags('séquestre de location-vente')
@ApiBearerAuth()
@Controller('sequestre-location-vente')
export class LocationVenteEscrowController {
  constructor(
    private readonly locationVente: LocationVenteEscrowService,
    private readonly mediation: MediationService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Mes séquestres de location-vente (acheteur-locataire ou bailleur)' })
  mine(@CurrentUser() user: RequestUser): Promise<LocationVenteEscrowView[]> {
    return this.locationVente.listMine(user.id);
  }

  @Post()
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: OpenLocationVenteEscrowDto })
  @ApiOperation({ summary: 'Ouvrir un séquestre sur une annonce de location-vente publiée' })
  open(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(openLocationVenteEscrowSchema)) dto: OpenLocationVenteEscrowInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.open(user.id, dto.listingId, ctx);
  }

  @Post('financer')
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: FundLocationVenteEscrowDto })
  @ApiOperation({ summary: 'Déposer l’avance + la caution via Mobile Money' })
  fund(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(fundLocationVenteEscrowSchema)) dto: FundLocationVenteEscrowInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ paymentId: string; providerRef: string; state: string; redirectUrl?: string }> {
    return this.locationVente.fund(user.id, dto, ctx);
  }

  @Post('confirmer-entree')
  @ApiBody({ type: ConfirmEntreeLocationVenteDto })
  @ApiOperation({ summary: 'Confirmer (ou non) son entrée effective dans les lieux' })
  confirmEntree(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(confirmEntreeLocationVenteSchema)) dto: ConfirmEntreeLocationVenteInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.confirmEntree(user.id, dto, ctx);
  }

  @Post('echeance')
  @ApiBody({ type: PayerEcheanceLocationVenteDto })
  @ApiOperation({ summary: 'Payer l’échéance mensuelle courante via Mobile Money' })
  payerEcheance(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(payerEcheanceLocationVenteSchema)) dto: PayerEcheanceLocationVenteInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ paymentId: string; providerRef: string; redirectUrl?: string }> {
    return this.locationVente.payerEcheance(user.id, dto, ctx);
  }

  @Post('option/lever')
  @ApiBody({ type: LeverOptionDto })
  @ApiOperation({ summary: 'Lever l’option d’achat avant l’expiration du délai' })
  leverOption(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(leverOptionSchema)) dto: LeverOptionInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.leverOption(user.id, dto, ctx);
  }

  @Post('option/expiree')
  @ApiBody({ type: ConstaterOptionExpireeDto })
  @ApiOperation({ summary: 'Constater que le délai d’option est dépassé sans levée' })
  constaterOptionExpiree(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(constaterOptionExpireeSchema)) dto: ConstaterOptionExpireeInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.constaterOptionExpiree(user.id, user.role, dto, ctx);
  }

  @Post('annuler')
  @ApiBody({ type: AnnulerLocationVenteDto })
  @ApiOperation({ summary: 'Annuler la location-vente' })
  annuler(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(annulerLocationVenteSchema)) dto: AnnulerLocationVenteInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.annuler(user.id, user.role, dto, ctx);
  }

  @Post('litige')
  @ApiBody({ type: OpenLitigeLocationVenteDto })
  @ApiOperation({ summary: 'Ouvrir un litige sur un séquestre de location-vente' })
  litige(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(openLitigeLocationVenteSchema)) dto: OpenLitigeLocationVenteInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.ouvrirLitige(user.id, dto, ctx);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’un séquestre de location-vente (parties uniquement)' })
  view(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LocationVenteEscrowView> {
    return this.locationVente.view(user.id, id);
  }

  @Get(':id/mediation')
  @ApiOperation({ summary: 'Fil de médiation du litige (parties uniquement)' })
  mediationThread(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MediationThread> {
    return this.mediation.thread(user.id, id, false);
  }

  @Post(':id/mediation')
  @ApiOperation({ summary: 'Écrire dans le fil de médiation (coordonnées masquées)' })
  postMediation(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(postMediationMessageSchema)) dto: PostMediationMessageInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<MediationThread> {
    return this.mediation.postMessage(user.id, id, dto, false, ctx);
  }
}
