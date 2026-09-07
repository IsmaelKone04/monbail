import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  updatePricingSchema,
  type ReceiptListItem,
  type ReceiptView,
  type Tarifs,
  type UpdatePricingInput,
} from '@monbail/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { PricingService } from './pricing.service.js';
import { ReceiptService } from './receipt.service.js';

@ApiTags('tarifs & reçus')
@Controller()
export class BillingController {
  constructor(
    private readonly pricing: PricingService,
    private readonly receipts: ReceiptService,
  ) {}

  @Get('tarifs')
  @Public()
  @ApiOperation({ summary: 'Barème public : commissions, boosts, pack vente sécurisée' })
  tarifs(): Promise<Tarifs> {
    return this.pricing.tarifs();
  }

  @Get('admin/tarifs')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Barème courant' })
  adminTarifs(): Promise<Tarifs> {
    return this.pricing.tarifs();
  }

  @Patch('admin/tarifs')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Ajuster le barème (sans redéploiement)' })
  async update(
    @CurrentUser() admin: RequestUser,
    @Body(new ZodValidationPipe(updatePricingSchema)) dto: UpdatePricingInput,
  ): Promise<Tarifs> {
    await this.pricing.update(admin.id, dto);
    return this.pricing.tarifs();
  }

  @Get('compte/recus')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mes reçus' })
  mine(@CurrentUser() user: RequestUser): Promise<ReceiptListItem[]> {
    return this.receipts.listMine(user.id);
  }

  @Get('compte/recus/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Un de mes reçus (détail imprimable)' })
  view(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptView> {
    return this.receipts.view(user.id, id);
  }

  @Get('admin/recus')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Tous les reçus émis' })
  adminList(): Promise<ReceiptListItem[]> {
    return this.receipts.adminList();
  }

  @Get('admin/recus/:id')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Détail d’un reçu' })
  adminView(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptView> {
    return this.receipts.view(admin.id, id, true);
  }
}
