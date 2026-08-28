import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  listMessagesQuerySchema,
  sendMessageSchema,
  startConversationSchema,
  type Conversation,
  type ConversationDetail,
  type ListMessagesQuery,
  type SendMessageInput,
  type StartConversationInput,
} from '@monbail/domain';
import { ClientInfoParam, type ClientInfo } from '../common/decorators/client-info.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { NonAdminGuard } from '../common/guards/non-admin.guard.js';
import { RequireKyc } from '../common/decorators/require-kyc.decorator.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import type { RequestUser } from '../common/types/request-user.js';
import { ChatService } from './chat.service.js';
import { SendMessageDto, StartConversationDto } from './dto/chat.dto.js';

@ApiTags('messagerie')
@ApiBearerAuth()
@Controller('chat/conversations')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  @ApiOperation({ summary: 'Mes conversations, les plus récentes en tête' })
  list(@CurrentUser() user: RequestUser): Promise<Conversation[]> {
    return this.chat.listConversations(user.id);
  }

  @Post()
  @RequireKyc()
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: StartConversationDto })
  @ApiOperation({ summary: 'Ouvrir (ou retrouver) la conversation d’une annonce' })
  start(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(startConversationSchema)) dto: StartConversationInput,
    @ClientInfoParam() ctx: ClientInfo,
  ): Promise<ConversationDetail> {
    return this.chat.startConversation(user.id, dto, ctx);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’une conversation + page de messages' })
  get(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(listMessagesQuerySchema)) query: ListMessagesQuery,
  ): Promise<ConversationDetail> {
    return this.chat.getConversation(user.id, id, query);
  }

  @Post(':id/messages')
  @UseGuards(NonAdminGuard)
  @ApiBody({ type: SendMessageDto })
  @ApiOperation({ summary: 'Envoyer un message (coordonnées masquées automatiquement)' })
  send(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(sendMessageSchema)) dto: SendMessageInput,
    @ClientInfoParam() ctx: ClientInfo,
  ) {
    return this.chat.sendMessage(user.id, id, dto, ctx);
  }

  @Post(':id/lu')
  @ApiOperation({ summary: 'Marquer les messages reçus de cette conversation comme lus' })
  markRead(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ misAJour: number; at: string }> {
    return this.chat.markConversationRead(user.id, id);
  }
}
