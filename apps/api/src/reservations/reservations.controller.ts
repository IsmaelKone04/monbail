import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  availabilityBlockSchema,
  cancelReservationSchema,
  confirmArriveeSchema,
  createReservationSchema,
  devisSejourSchema,
  fundReservationSchema,
  reservationDecisionSchema,
  stayLitigeSchema,
  type AvailabilityBlock,
  type AvailabilityBlockInput,
  type CancelReservationInput,
  type ConfirmArriveeInput,
  type CreateReservationInput,
  type DevisSejourInput,
  type DevisSejourView,
  type FundReservationInput,
  type ListingAvailability,
  type ReservationDecisionInput,
  type ReservationDetail,
  type ReservationSummary,
  type StayLitigeInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { RequireKyc } from '../common/decorators/require-kyc.decorator.js';
import { NonAdminGuard } from '../common/guards/non-admin.guard.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import {
  AvailabilityBlockDto,
  CancelReservationDto,
  ConfirmArriveeDto,
  CreateReservationDto,
  DevisSejourDto,
  FundReservationDto,
  ReservationDecisionDto,
  StayLitigeDto,
} from './dto/reservation.dto.js';
import { ReservationsService } from './reservations.service.js';

@ApiTags('réservations courte durée')
@ApiBearerAuth()
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  // ── Calendrier & devis (publics) ─────────────────────────────────────────

  @Get('annonces/:listingId/disponibilite')
  @Public()
  @ApiOperation({ summary: 'Calendrier de disponibilité d’une annonce courte durée' })
  availability(@Param('listingId', ParseUUIDPipe) listingId: string): Promise<ListingAvailability> {
    return this.reservations.availability(listingId);
  }

  @Post('devis')
  @Public()
  @HttpCode(200)
  @ApiBody({ type: DevisSejourDto })
  @ApiOperation({ summary: 'Calculer le prix d’un séjour pour une période' })
  devis(
    @Body(new ZodValidationPipe(devisSejourSchema)) dto: DevisSejourInput,
  ): Promise<DevisSejourView> {
    return this.reservations.devis(dto);
  }

  // ── Gestion du calendrier par l'hôte ─────────────────────────────────────

  @Post('annonces/:listingId/blocages')
  @ApiBody({ type: AvailabilityBlockDto })
  @ApiOperation({ summary: '[Hôte] Bloquer une période dans le calendrier' })
  bloquer(
    @CurrentUser() user: RequestUser,
    @Param('listingId', ParseUUIDPipe) listingId: string,
    @Body(new ZodValidationPipe(availabilityBlockSchema)) dto: AvailabilityBlockInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<AvailabilityBlock> {
    return this.reservations.blockDates(user.id, listingId, dto, ctx);
  }

  @Delete('annonces/:listingId/blocages/:blockId')
  @ApiOperation({ summary: '[Hôte] Lever un blocage manuel' })
  debloquer(
    @CurrentUser() user: RequestUser,
    @Param('listingId', ParseUUIDPipe) listingId: string,
    @Param('blockId', ParseUUIDPipe) blockId: string,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ ok: true }> {
    return this.reservations.unblock(user.id, listingId, blockId, ctx);
  }

  // ── Réservations ─────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'Mes réservations (voyageur ou hôte)' })
  mine(@CurrentUser() user: RequestUser): Promise<ReservationSummary[]> {
    return this.reservations.mine(user.id);
  }

  @Post()
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: CreateReservationDto })
  @ApiOperation({ summary: 'Demander une réservation sur une annonce courte durée' })
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createReservationSchema)) dto: CreateReservationInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ReservationDetail> {
    return this.reservations.create(user.id, dto, ctx);
  }

  @Post('decision')
  @ApiBody({ type: ReservationDecisionDto })
  @ApiOperation({ summary: '[Hôte] Accepter ou refuser une demande de réservation' })
  decider(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(reservationDecisionSchema)) dto: ReservationDecisionInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ReservationDetail> {
    return this.reservations.decider(user.id, dto, ctx);
  }

  @Post('financer')
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: FundReservationDto })
  @ApiOperation({ summary: 'Payer le séjour (dépôt en séquestre) via Mobile Money' })
  financer(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(fundReservationSchema)) dto: FundReservationInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ paymentId: string; providerRef: string; state: string; redirectUrl?: string }> {
    return this.reservations.fund(user.id, dto, ctx);
  }

  @Post('confirmer-arrivee')
  @ApiBody({ type: ConfirmArriveeDto })
  @ApiOperation({ summary: '[Voyageur] Confirmer son arrivée dans le logement' })
  confirmerArrivee(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(confirmArriveeSchema)) dto: ConfirmArriveeInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ReservationDetail> {
    return this.reservations.confirmerArrivee(user.id, dto.reservationId, ctx);
  }

  @Post('annuler')
  @ApiBody({ type: CancelReservationDto })
  @ApiOperation({ summary: 'Annuler une réservation (barème d’annulation appliqué)' })
  annuler(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(cancelReservationSchema)) dto: CancelReservationInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ReservationDetail> {
    return this.reservations.annuler(user.id, dto.reservationId, dto.motif, ctx);
  }

  @Post('litige')
  @ApiBody({ type: StayLitigeDto })
  @ApiOperation({ summary: 'Ouvrir un litige sur une réservation' })
  litige(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(stayLitigeSchema)) dto: StayLitigeInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ReservationDetail> {
    return this.reservations.ouvrirLitige(user.id, dto.reservationId, dto.motif, ctx);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’une réservation (parties uniquement)' })
  detail(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReservationDetail> {
    return this.reservations.detail(user.id, id);
  }
}
