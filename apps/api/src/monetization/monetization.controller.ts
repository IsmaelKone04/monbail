import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  BoostOffer,
  UserRole,
  buyBoostSchema,
  buySalePackSchema,
  salePackTaskUpdateSchema,
  type BoostView,
  type BuyBoostInput,
  type BuySalePackInput,
  type SalePackTaskUpdateInput,
  type SalePackView,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { NonAdminGuard } from '../common/guards/non-admin.guard.js';
import { Public } from '../common/decorators/public.decorator.js';
import { RequireKyc } from '../common/decorators/require-kyc.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UseGuards } from '@nestjs/common';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { BoostService } from './boost.service.js';
import { SalePackService } from './sale-pack.service.js';

@ApiTags('monétisation')
@Controller()
export class MonetizationController {
  constructor(
    private readonly boost: BoostService,
    private readonly salePack: SalePackService,
  ) {}

  // ── Boosts ───────────────────────────────────────────────────────────────

  @Get('boosts/offres')
  @Public()
  @ApiOperation({ summary: 'Offres de mise en avant disponibles' })
  offres(): Array<{ offer: BoostOffer; libelle: string; dureeJours: number }> {
    return this.boost.offres();
  }

  @Post('listings/:id/boost')
  @ApiBearerAuth()
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiOperation({ summary: 'Booster une de mes annonces (paiement Mobile Money)' })
  buyBoost(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(buyBoostSchema)) dto: BuyBoostInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ paymentId: string; providerRef: string; montant: number }> {
    return this.boost.buy(user.id, id, dto, ctx);
  }

  @Get('compte/boosts')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mes mises en avant' })
  myBoosts(@CurrentUser() user: RequestUser): Promise<BoostView[]> {
    return this.boost.listMine(user.id);
  }

  @Get('admin/boosts')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Toutes les mises en avant' })
  adminBoosts(): Promise<BoostView[]> {
    return this.boost.adminList();
  }

  // ── Pack vente sécurisée ─────────────────────────────────────────────────

  @Post('listings/:id/pack-vente')
  @ApiBearerAuth()
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiOperation({ summary: 'Souscrire le pack vente sécurisée pour une annonce de vente' })
  buyPack(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(buySalePackSchema)) dto: BuySalePackInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<{ paymentId: string; providerRef: string; montant: number }> {
    return this.salePack.buy(user.id, id, dto, ctx);
  }

  @Get('listings/:id/pack-vente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'État du pack vente sécurisée de mon annonce' })
  myPack(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SalePackView | null> {
    return this.salePack.getMine(user.id, id);
  }

  @Get('admin/pack-vente')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Commandes de pack vente sécurisée' })
  adminPacks(@Query('status') status?: string): Promise<SalePackView[]> {
    return this.salePack.adminList(status);
  }

  @Post('admin/pack-vente/:id/taches')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Avancer les tâches (vérif foncière, photos pro)' })
  updateTasks(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(salePackTaskUpdateSchema)) dto: SalePackTaskUpdateInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<SalePackView> {
    return this.salePack.updateTasks(admin.id, id, dto, ctx);
  }
}
