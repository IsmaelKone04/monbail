import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  EscrowState,
  SaleEscrowState,
  arbitrageSchema,
  marquerActeNotarieSchema,
  postMediationMessageSchema,
  type ArbitrageInput,
  type MarquerActeNotarieInput,
  type MediationThread,
  type PostMediationMessageInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { UserRole } from '@monbail/domain';
import type { RequestUser } from '../common/types/request-user.js';
import { ArbitrageDto } from './dto/escrow.dto.js';
import { MarquerActeNotarieDto } from './dto/sale-escrow.dto.js';
import { EscrowService, type EscrowView } from './escrow.service.js';
import { MediationService } from './mediation.service.js';
import { SaleEscrowService, type SaleEscrowView } from './sale-escrow.service.js';

@ApiTags('séquestre')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/escrow')
export class AdminEscrowController {
  constructor(
    private readonly escrow: EscrowService,
    private readonly sales: SaleEscrowService,
    private readonly mediation: MediationService,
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
}
