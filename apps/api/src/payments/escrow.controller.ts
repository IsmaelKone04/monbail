import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  confirmEntreeSchema,
  fundEscrowSchema,
  openEscrowSchema,
  openLitigeSchema,
  postMediationMessageSchema,
  type ConfirmEntreeInput,
  type FundEscrowInput,
  type MediationThread,
  type OpenEscrowInput,
  type OpenLitigeInput,
  type PostMediationMessageInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { NonAdminGuard } from '../common/guards/non-admin.guard.js';
import { RequireKyc } from '../common/decorators/require-kyc.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { ConfirmEntreeDto, FundEscrowDto, OpenEscrowDto, OpenLitigeDto } from './dto/escrow.dto.js';
import { EscrowService, type EscrowView } from './escrow.service.js';
import { MediationService } from './mediation.service.js';

@ApiTags('séquestre')
@ApiBearerAuth()
@Controller('escrow')
export class EscrowController {
  constructor(
    private readonly escrow: EscrowService,
    private readonly mediation: MediationService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Mes séquestres de location (locataire ou bailleur)' })
  mine(@CurrentUser() user: RequestUser): Promise<EscrowView[]> {
    return this.escrow.listMine(user.id);
  }

  @Post()
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: OpenEscrowDto })
  @ApiOperation({ summary: 'Ouvrir un séquestre sur une annonce de location publiée' })
  open(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(openEscrowSchema)) dto: OpenEscrowInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<EscrowView> {
    return this.escrow.open(user.id, dto.listingId, ctx);
  }

  @Post('financer')
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: FundEscrowDto })
  @ApiOperation({ summary: 'Déposer l’avance + la caution via Mobile Money' })
  fund(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(fundEscrowSchema)) dto: FundEscrowInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ paymentId: string; providerRef: string; state: string; redirectUrl?: string }> {
    return this.escrow.fund(user.id, dto, ctx);
  }

  @Post('confirmer-entree')
  @ApiBody({ type: ConfirmEntreeDto })
  @ApiOperation({ summary: 'Confirmer (ou non) son entrée effective dans les lieux' })
  confirmEntree(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(confirmEntreeSchema)) dto: ConfirmEntreeInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<EscrowView> {
    return this.escrow.confirmEntree(user.id, dto, ctx);
  }

  @Post('litige')
  @ApiBody({ type: OpenLitigeDto })
  @ApiOperation({ summary: 'Ouvrir un litige sur un séquestre' })
  litige(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(openLitigeSchema)) dto: OpenLitigeInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<EscrowView> {
    return this.escrow.ouvrirLitige(user.id, dto, ctx);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’un séquestre (parties uniquement)' })
  view(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EscrowView> {
    return this.escrow.view(user.id, id);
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
