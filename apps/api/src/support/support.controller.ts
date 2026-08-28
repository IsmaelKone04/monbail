import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  SupportTicketStatus,
  UserRole,
  adminTicketUpdateSchema,
  openTicketSchema,
  replyTicketSchema,
  type AdminTicketUpdateInput,
  type OpenTicketInput,
  type ReplyTicketInput,
  type SupportTicketListItem,
  type SupportTicketView,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { SupportService } from './support.service.js';

@ApiTags('support')
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get('contact')
  @Public()
  @ApiOperation({ summary: 'Coordonnées du support (WhatsApp, téléphone, e-mail)' })
  contact(): { whatsapp: string; telephone: string; email: string } {
    return this.support.contactInfo();
  }

  @Post('tickets')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ouvrir un ticket de support' })
  open(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(openTicketSchema)) dto: OpenTicketInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<SupportTicketView> {
    return this.support.open(user.id, dto, ctx);
  }

  @Get('tickets')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mes tickets de support' })
  mine(@CurrentUser() user: RequestUser): Promise<SupportTicketListItem[]> {
    return this.support.listMine(user.id);
  }

  @Get('tickets/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Un de mes tickets' })
  get(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SupportTicketView> {
    return this.support.getMine(user.id, id);
  }

  @Post('tickets/:id/messages')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Répondre sur un de mes tickets' })
  reply(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(replyTicketSchema)) dto: ReplyTicketInput,
  ): Promise<SupportTicketView> {
    return this.support.reply(user.id, id, dto);
  }
}

@ApiTags('support')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/support')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: '[Admin] File des tickets, priorité décroissante' })
  list(@Query('status') status?: string): Promise<SupportTicketListItem[]> {
    const s =
      status && (Object.values(SupportTicketStatus) as string[]).includes(status)
        ? (status as SupportTicketStatus)
        : undefined;
    return this.support.adminList(s);
  }

  @Get(':id')
  @ApiOperation({ summary: '[Admin] Un ticket avec les notes internes' })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<SupportTicketView> {
    return this.support.adminGet(id);
  }

  @Post(':id')
  @ApiOperation({ summary: '[Admin] Mettre à jour un ticket (statut / priorité / assignation / réponse)' })
  update(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(adminTicketUpdateSchema)) dto: AdminTicketUpdateInput,
  ): Promise<SupportTicketView> {
    return this.support.adminUpdate(admin.id, id, dto);
  }
}
