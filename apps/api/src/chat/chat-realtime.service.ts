import { Injectable, Logger } from '@nestjs/common';
import type { Server } from 'socket.io';
import { WS_EVENTS, type ChatMessage } from '@monbail/domain';

/**
 * Émetteur temps réel de la messagerie. Isolé du gateway pour casser le cycle
 * d'injection (le service métier `ChatService` émet des événements sans dépendre
 * du gateway, qui lui dépend du service). Le gateway appelle `bind()` une fois
 * le serveur Socket.IO initialisé.
 *
 * Convention de rooms :
 *   - `user:<userId>`  — tous les onglets/appareils d'un utilisateur ;
 *   - `conv:<conversationId>` — les sockets ayant explicitement ouvert ce fil
 *     (sert à la frappe et aux accusés de lecture, jamais au contenu).
 */
@Injectable()
export class ChatRealtimeService {
  private readonly logger = new Logger(ChatRealtimeService.name);
  private server: Server | null = null;

  bind(server: Server): void {
    this.server = server;
  }

  private get io(): Server | null {
    if (!this.server) {
      this.logger.warn('Serveur Socket.IO non initialisé — événement temps réel ignoré');
    }
    return this.server;
  }

  static userRoom(userId: string): string {
    return `user:${userId}`;
  }

  static conversationRoom(conversationId: string): string {
    return `conv:${conversationId}`;
  }

  /**
   * Nouveau message livré à un destinataire précis (room `user:`), avec le
   * corps déjà adapté à son point de vue (clair pour l'expéditeur, masqué pour
   * l'autre). Émettre par utilisateur — et non à la room de conversation —
   * garantit que personne ne reçoit une version qui ne lui est pas destinée.
   */
  emitNewMessage(recipientUserId: string, message: ChatMessage): void {
    this.io
      ?.to(ChatRealtimeService.userRoom(recipientUserId))
      .emit(WS_EVENTS.MESSAGE_NEW, message);
  }

  /** Accusé de lecture : le lecteur a vu les messages jusqu'à `at`. */
  emitRead(
    conversationId: string,
    participantIds: readonly string[],
    readerId: string,
    at: string,
  ): void {
    const io = this.io;
    if (!io) return;
    const payload = { conversationId, readerId, at };
    for (const id of participantIds) {
      io.to(ChatRealtimeService.userRoom(id)).emit(WS_EVENTS.MESSAGE_READ, payload);
    }
  }

  /** Indicateur de frappe, relayé aux autres sockets du fil. */
  emitTyping(conversationId: string, fromUserId: string, actif: boolean): void {
    this.io
      ?.to(ChatRealtimeService.conversationRoom(conversationId))
      .except(ChatRealtimeService.userRoom(fromUserId))
      .emit(WS_EVENTS.TYPING, { conversationId, userId: fromUserId, actif });
  }
}
