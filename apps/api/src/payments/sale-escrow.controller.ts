import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  annulerVenteSchema,
  enregistrerCompromisSchema,
  fundArrhesSchema,
  openSaleEscrowSchema,
  type AnnulerVenteInput,
  type EnregistrerCompromisInput,
  type FundArrhesInput,
  type OpenSaleEscrowInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { NonAdminGuard } from '../common/guards/non-admin.guard.js';
import { RequireKyc } from '../common/decorators/require-kyc.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import {
  AnnulerVenteDto,
  EnregistrerCompromisDto,
  FundArrhesDto,
  OpenSaleEscrowDto,
} from './dto/sale-escrow.dto.js';
import { SaleEscrowService, type SaleEscrowView } from './sale-escrow.service.js';

@ApiTags('séquestre de vente')
@ApiBearerAuth()
@Controller('sequestre-vente')
export class SaleEscrowController {
  constructor(private readonly sales: SaleEscrowService) {}

  @Get()
  @ApiOperation({ summary: 'Mes séquestres de vente (acheteur ou vendeur)' })
  mine(@CurrentUser() user: RequestUser): Promise<SaleEscrowView[]> {
    return this.sales.listMine(user.id);
  }

  @Post()
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: OpenSaleEscrowDto })
  @ApiOperation({ summary: 'Ouvrir un séquestre sur une annonce de vente publiée' })
  open(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(openSaleEscrowSchema)) dto: OpenSaleEscrowInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<SaleEscrowView> {
    return this.sales.open(user.id, dto.listingId, ctx);
  }

  @Post('arrhes')
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: FundArrhesDto })
  @ApiOperation({ summary: 'Déposer les arrhes via Mobile Money' })
  fundArrhes(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(fundArrhesSchema)) dto: FundArrhesInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ paymentId: string; providerRef: string; redirectUrl?: string }> {
    return this.sales.fundArrhes(user.id, dto, ctx);
  }

  @Post('compromis')
  @ApiBody({ type: EnregistrerCompromisDto })
  @ApiOperation({ summary: 'Enregistrer la signature du compromis de vente (vendeur ou admin)' })
  compromis(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(enregistrerCompromisSchema)) dto: EnregistrerCompromisInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<SaleEscrowView> {
    return this.sales.enregistrerCompromis(user.id, user.role, dto, ctx);
  }

  @Post('annuler')
  @ApiBody({ type: AnnulerVenteDto })
  @ApiOperation({ summary: 'Annuler la vente et rembourser l’acheteur' })
  annuler(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(annulerVenteSchema)) dto: AnnulerVenteInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<SaleEscrowView> {
    return this.sales.annuler(user.id, user.role, dto, ctx);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’un séquestre de vente (parties uniquement)' })
  view(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SaleEscrowView> {
    return this.sales.view(user.id, id);
  }
}
