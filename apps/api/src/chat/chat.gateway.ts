import { Logger, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import type { Server } from 'socket.io';
import {
  WS_EVENTS,
  wsJoinSchema,
  wsMessageReadSchema,
  wsTypingSchema,
  type JwtPayload,
} from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RequestUser } from '../common/types/request-user.js';
import { ChatRealtimeService } from './chat-realtime.service.js';
import { ChatService } from './chat.service.js';
import { WsAuthGuard, type AuthenticatedSocket } from './ws-auth.guard.js';

/**
 * Passerelle temps réel de la messagerie (namespace `/chat`).
 *
 * Authentification : l'access token JWT est passé dans `handshake.auth.token`
 * (ou l'en-tête `Authorization`). Un socket non authentifié est fermé
 * immédiatement. La passerelle ne fait que **diffuser** : toute écriture passe
 * par le REST (`ChatController` → `ChatService`).
 */
@WebSocketGateway({
  namespace: 'chat',
  // La liste blanche CORS est appliquée par l'adaptateur ; on la reprend ici
  // pour le transport WebSocket (l'en-tête Origin est vérifié au handshake).
  cors: { credentials: true },
})
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly realtime: ChatRealtimeService,
  ) {}

  afterInit(server: Server): void {
    this.realtime.bind(server);
    // Middleware d'authentification : bloque la poignée de main tant que le
    // jeton n'est pas validé. `connect` ne se déclenche côté client qu'ensuite,
    // donc `socket.data.user` est toujours présent dans les handlers.
    server.use((socket, next) => {
      this.authenticate(socket as AuthenticatedSocket)
        .then((user) => {
          (socket as AuthenticatedSocket).data.user = user;
          next();
        })
        .catch((err: Error) => {
          this.logger.debug(`Connexion chat refusée : ${err.message}`);
          next(new Error('Authentification requise'));
        });
    });
    this.logger.log('Passerelle chat initialisée');
  }

  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    const user = client.data.user;
    if (!user) {
      client.disconnect(true);
      return;
    }
    await client.join(ChatRealtimeService.userRoom(user.id));
    this.prisma.user
      .update({ where: { id: user.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }

  handleDisconnect(client: AuthenticatedSocket): void {
    const user = client.data?.user;
    if (user) {
      this.prisma.user
        .update({ where: { id: user.id }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    }
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage(WS_EVENTS.PRESENCE)
  handlePing(@ConnectedSocket() client: AuthenticatedSocket): { ok: true } {
    void client;
    return { ok: true };
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('conversation:join')
  async handleJoin(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: unknown,
  ): Promise<{ joined: string }> {
    const { conversationId } = this.parse(wsJoinSchema, body);
    await this.chat.assertCanJoin(client.data.user!.id, conversationId);
    await client.join(ChatRealtimeService.conversationRoom(conversationId));
    return { joined: conversationId };
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('conversation:leave')
  async handleLeave(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: unknown,
  ): Promise<{ left: string }> {
    const { conversationId } = this.parse(wsJoinSchema, body);
    await client.leave(ChatRealtimeService.conversationRoom(conversationId));
    return { left: conversationId };
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage(WS_EVENTS.TYPING)
  async handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const input = this.parse(wsTypingSchema, body);
    await this.chat.assertCanJoin(client.data.user!.id, input.conversationId);
    this.realtime.emitTyping(input.conversationId, client.data.user!.id, input.actif);
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage(WS_EVENTS.MESSAGE_READ)
  async handleRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: unknown,
  ): Promise<{ misAJour: number }> {
    const { conversationId } = this.parse(wsMessageReadSchema, body);
    const res = await this.chat.markConversationRead(client.data.user!.id, conversationId);
    return { misAJour: res.misAJour };
  }

  // ── Privé ─────────────────────────────────────────────────────────────────

  private async authenticate(client: AuthenticatedSocket): Promise<RequestUser> {
    const raw =
      (typeof client.handshake.auth?.token === 'string' ? client.handshake.auth.token : null) ??
      this.bearerFromHeader(client.handshake.headers.authorization);
    if (!raw) throw new WsException('Jeton manquant');

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(raw, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new WsException('Jeton invalide ou expiré');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, kycStatus: true, isSuspended: true },
    });
    if (!user || user.isSuspended) throw new WsException('Compte indisponible');
    return {
      id: user.id,
      role: user.role as RequestUser['role'],
      kycStatus: user.kycStatus as RequestUser['kycStatus'],
      organisationId: payload.org ?? null,
    };
  }

  private bearerFromHeader(header: string | undefined): string | null {
    if (!header) return null;
    const [scheme, token] = header.split(' ');
    return scheme?.toLowerCase() === 'bearer' && token ? token : null;
  }

  private parse<T>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T } }, body: unknown): T {
    const res = schema.safeParse(body);
    if (!res.success || res.data === undefined) throw new WsException('Charge utile invalide');
    return res.data;
  }
}
