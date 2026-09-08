import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ShortStayEscrowState,
  UserRole,
  stayArbitrageSchema,
  type StayArbitrageInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { ShortStayEscrowService } from '../payments/short-stay-escrow.service.js';
import { StayArbitrageDto } from './dto/reservation.dto.js';

@ApiTags('réservations courte durée')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/reservations')
export class AdminReservationsController {
  constructor(private readonly stayEscrow: ShortStayEscrowService) {}

  @Get('sequestres')
  @ApiOperation({ summary: '[Admin] Lister les séquestres de séjour courte durée' })
  list(@Query('state') state?: string) {
    const valide = state && (Object.values(ShortStayEscrowState) as string[]).includes(state);
    return this.stayEscrow.adminList(valide ? (state as ShortStayEscrowState) : undefined);
  }

  @Post('relancer-liberation')
  @ApiOperation({
    summary: '[Admin] Forcer la libération des séjours arrivés à échéance (arrivée + 24 h)',
  })
  async relancerLiberation(): Promise<{ ok: true }> {
    await this.stayEscrow.libererSejours();
    return { ok: true };
  }

  @Post('relancer-expiration')
  @ApiOperation({ summary: '[Admin] Forcer l’expiration des réservations non payées' })
  async relancerExpiration(): Promise<{ ok: true }> {
    await this.stayEscrow.expirerReservations();
    return { ok: true };
  }

  @Post('arbitrer')
  @ApiBody({ type: StayArbitrageDto })
  @ApiOperation({ summary: '[Admin] Trancher un litige de séjour courte durée' })
  arbitrer(
    @CurrentUser() admin: RequestUser,
    @Body(new ZodValidationPipe(stayArbitrageSchema)) dto: StayArbitrageInput,
    @ClientInfoParam() ctx: ClientInfo,
  ) {
    return this.stayEscrow.arbitrer(
      admin.id,
      dto.reservationEscrowId,
      dto.issue,
      dto.partHote,
      dto.motivation,
      ctx,
    );
  }
}
