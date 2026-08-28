import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ReputationModule } from '../reputation/reputation.module.js';
import { ChatController } from './chat.controller.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatRealtimeService } from './chat-realtime.service.js';
import { ChatService } from './chat.service.js';
import { WsAuthGuard } from './ws-auth.guard.js';

@Module({
  imports: [NotificationsModule, ReputationModule, JwtModule.register({})],
  controllers: [ChatController],
  providers: [ChatService, ChatRealtimeService, ChatGateway, WsAuthGuard],
  exports: [ChatRealtimeService],
})
export class ChatModule {}
