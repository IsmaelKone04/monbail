import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Conversation as PrismaConversation, Message as PrismaMessage } from '@prisma/client';
import {
  KycStatus,
  ListingStatus,
  ScoreEventReason,
  analyserMessageChat,
  type ChatMessage,
  type Conversation,
  type ConversationDetail,
  type ListMessagesQuery,
  type SendMessageInput,
  type StartConversationInput,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { HashingService } from '../common/crypto/hashing.service.js';
import { AppConfigService } from '../config/config.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScoreService } from '../reputation/score.service.js';
import { StorageService } from '../storage/storage.service.js';
import { ChatRealtimeService } from './chat-realtime.service.js';

type Ctx = { ip: string | null; userAgent: string | null };

interface MessageRow extends PrismaMessage {
  sender: { id: string; fullName: string; role: string };
}

/**
 * Messagerie interne bailleur ↔ locataire, une conversation par annonce.
 *
 * Règles :
 *   - seul le REST écrit (le WebSocket ne fait que diffuser) ;
 *   - tout message passe par `analyserMessageChat` : le texte original est
 *     conservé pour la modération, la version servie (`bodyMasked`) a les
 *     coordonnées retirées ; l'expéditeur revoit son propre texte en clair ;
 *   - un message de gravité ≥ seuil ouvre un signalement anti-fraude.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly hashing: HashingService,
    private readonly config: AppConfigService,
    private readonly realtime: ChatRealtimeService,
    private readonly score: ScoreService,
  ) {}

  // ── Ouverture ─────────────────────────────────────────────────────────────

  async startConversation(
    userId: string,
    input: StartConversationInput,
    ctx: Ctx,
  ): Promise<ConversationDetail> {
    const listing = await this.prisma.listing.findUnique({
      where: { id: input.listingId },
      select: { id: true, titre: true, status: true, ownerId: true },
    });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.ownerId === userId) {
      throw new ForbiddenException('Vous ne pouvez pas ouvrir une conversation sur votre annonce');
    }
    if (listing.status !== ListingStatus.PUBLIEE && listing.status !== ListingStatus.RESERVEE) {
      throw new BadRequestException('Cette annonce n’est pas ouverte aux échanges');
    }

    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { kycStatus: true },
    });
    if (me?.kycStatus !== KycStatus.VERIFIE) {
      throw new ForbiddenException('Un compte vérifié (KYC) est requis pour contacter un bailleur');
    }

    const conversation = await this.prisma.conversation.upsert({
      where: { listingId_locataireId: { listingId: listing.id, locataireId: userId } },
      create: { listingId: listing.id, locataireId: userId, proprietaireId: listing.ownerId },
      update: {},
    });

    if (input.message) {
      await this.sendMessage(userId, conversation.id, { body: input.message, attachments: [] }, ctx);
    }
    return this.getConversation(userId, conversation.id, {
      limit: this.config.get('CHAT_HISTORY_PAGE_SIZE'),
    });
  }

  // ── Lecture ───────────────────────────────────────────────────────────────

  async listConversations(userId: string): Promise<Conversation[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { OR: [{ locataireId: userId }, { proprietaireId: userId }] },
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      include: {
        listing: { select: { titre: true } },
        locataire: { select: { id: true, fullName: true, role: true } },
        proprietaire: { select: { id: true, fullName: true, role: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { sender: { select: { id: true, fullName: true, role: true } } },
        },
      },
    });

    const counts = await this.prisma.message.groupBy({
      by: ['conversationId'],
      where: {
        conversation: { OR: [{ locataireId: userId }, { proprietaireId: userId }] },
        senderId: { not: userId },
        readAt: null,
      },
      _count: { _all: true },
    });
    const nonLusByConv = new Map(counts.map((c) => [c.conversationId, c._count._all]));

    return rows.map((row) => ({
      id: row.id,
      listingId: row.listingId,
      listingTitre: row.listing.titre,
      contactDebloque: row.contactDebloque,
      participants: [
        { id: row.locataire.id, fullName: row.locataire.fullName, role: row.locataire.role },
        {
          id: row.proprietaire.id,
          fullName: row.proprietaire.fullName,
          role: row.proprietaire.role,
        },
      ],
      dernierMessage: row.messages[0]
        ? this.serialize(row.messages[0] as MessageRow, userId)
        : null,
      nonLus: nonLusByConv.get(row.id) ?? 0,
      updatedAt: (row.lastMessageAt ?? row.createdAt).toISOString(),
    }));
  }

  async getConversation(
    userId: string,
    conversationId: string,
    query: ListMessagesQuery,
  ): Promise<ConversationDetail> {
    const conv = await this.loadConversation(conversationId);
    this.assertParticipant(conv, userId);

    const limit = Math.min(query.limit, this.config.get('CHAT_HISTORY_PAGE_SIZE'));
    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        ...(query.before ? { createdAt: { lt: await this.cursorDate(query.before) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      include: { sender: { select: { id: true, fullName: true, role: true } } },
    });
    const aPlusAncien = messages.length > limit;
    const page = messages.slice(0, limit).reverse();

    const [listing, locataire, proprietaire, nonLus] = await Promise.all([
      this.prisma.listing.findUnique({
        where: { id: conv.listingId },
        select: { titre: true },
      }),
      this.prisma.user.findUnique({
        where: { id: conv.locataireId },
        select: { id: true, fullName: true, role: true },
      }),
      this.prisma.user.findUnique({
        where: { id: conv.proprietaireId },
        select: { id: true, fullName: true, role: true },
      }),
      this.prisma.message.count({
        where: { conversationId, senderId: { not: userId }, readAt: null },
      }),
    ]);

    return {
      id: conv.id,
      listingId: conv.listingId,
      listingTitre: listing?.titre ?? '—',
      contactDebloque: conv.contactDebloque,
      participants: [
        { id: locataire!.id, fullName: locataire!.fullName, role: locataire!.role },
        { id: proprietaire!.id, fullName: proprietaire!.fullName, role: proprietaire!.role },
      ],
      dernierMessage: page.length
        ? this.serialize(page[page.length - 1] as MessageRow, userId)
        : null,
      nonLus,
      updatedAt: (conv.lastMessageAt ?? conv.createdAt).toISOString(),
      messages: await Promise.all(page.map((m) => this.serializeWithUrls(m as MessageRow, userId))),
      aPlusAncien,
    };
  }

  // ── Écriture ──────────────────────────────────────────────────────────────

  async sendMessage(
    userId: string,
    conversationId: string,
    input: SendMessageInput,
    ctx: Ctx,
  ): Promise<ChatMessage> {
    const conv = await this.loadConversation(conversationId);
    this.assertParticipant(conv, userId);

    for (const key of input.attachments) {
      if (!key.startsWith(`chat/${userId}/`)) {
        throw new BadRequestException('Pièce jointe non reconnue');
      }
    }

    const analyse = analyserMessageChat(input.body);
    const destinataireId = conv.locataireId === userId ? conv.proprietaireId : conv.locataireId;

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          body: input.body,
          bodyMasked: analyse.texteMasque,
          suspect: analyse.suspect,
          avertissementArnaque: analyse.severite >= 2,
          severite: analyse.severite,
          raisons: analyse.raisons,
          attachments: input.attachments,
        },
        include: { sender: { select: { id: true, fullName: true, role: true } } },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: created.createdAt },
      });
      return created;
    });

    if (analyse.severite >= this.config.get('CHAT_FRAUD_SEVERITY_THRESHOLD')) {
      await this.signalerFraude(conversationId, userId, analyse.raisons, analyse.severite, ctx);
      await this.score.record(userId, ScoreEventReason.MESSAGE_MASQUE, `msg-masque:${message.id}`);
    }

    await this.notifications.push(destinataireId, 'CHAT_NOUVEAU_MESSAGE', {
      conversationId,
      apercu: analyse.texteMasque.slice(0, 120),
    });

    const payloadForRecipient = await this.serializeWithUrls(message as MessageRow, destinataireId);
    const payloadForSender = await this.serializeWithUrls(message as MessageRow, userId);
    // Chaque partie reçoit la version adaptée à son point de vue : l'expéditeur
    // revoit son texte, le destinataire la version masquée.
    this.realtime.emitNewMessage(userId, payloadForSender);
    this.realtime.emitNewMessage(destinataireId, payloadForRecipient);

    return payloadForSender;
  }

  async markConversationRead(
    userId: string,
    conversationId: string,
  ): Promise<{ misAJour: number; at: string }> {
    const conv = await this.loadConversation(conversationId);
    this.assertParticipant(conv, userId);
    const at = new Date();
    const res = await this.prisma.message.updateMany({
      where: { conversationId, senderId: { not: userId }, readAt: null },
      data: { readAt: at },
    });
    if (res.count > 0) {
      this.realtime.emitRead(
        conversationId,
        [conv.locataireId, conv.proprietaireId],
        userId,
        at.toISOString(),
      );
    }
    return { misAJour: res.count, at: at.toISOString() };
  }

  /** Utilisé par le gateway pour autoriser un `conversation:join`. */
  async assertCanJoin(userId: string, conversationId: string): Promise<void> {
    const conv = await this.loadConversation(conversationId);
    this.assertParticipant(conv, userId);
  }

  // ── Privé ─────────────────────────────────────────────────────────────────

  private async loadConversation(id: string): Promise<PrismaConversation> {
    const conv = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conv) throw new NotFoundException('Conversation introuvable');
    return conv;
  }

  private assertParticipant(conv: PrismaConversation, userId: string): void {
    if (conv.locataireId !== userId && conv.proprietaireId !== userId) {
      throw new ForbiddenException('Vous ne participez pas à cette conversation');
    }
  }

  private async cursorDate(messageId: string): Promise<Date> {
    const ref = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { createdAt: true },
    });
    if (!ref) throw new BadRequestException('Curseur invalide');
    return ref.createdAt;
  }

  /**
   * Sérialise un message pour un destinataire donné. L'expéditeur revoit son
   * texte original ; tout autre lecteur reçoit la version masquée.
   */
  private serialize(row: MessageRow, viewerId: string): ChatMessage {
    const estExpediteur = row.senderId === viewerId;
    return {
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      body: estExpediteur ? row.body : row.bodyMasked,
      masque: !estExpediteur && row.bodyMasked !== row.body,
      avertissementArnaque: row.avertissementArnaque,
      attachments: [],
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt?.toISOString() ?? null,
    };
  }

  private async serializeWithUrls(row: MessageRow, viewerId: string): Promise<ChatMessage> {
    const base = this.serialize(row, viewerId);
    const attachments = await Promise.all(
      row.attachments.map((key) => this.storage.createDownloadUrl(key)),
    );
    return { ...base, attachments };
  }

  private async signalerFraude(
    conversationId: string,
    senderId: string,
    raisons: string[],
    severite: number,
    ctx: Ctx,
  ): Promise<void> {
    await this.prisma.fraudSignal
      .create({
        data: {
          ipHash: this.hashing.pseudonymise(ctx.ip),
          pattern: `CHAT_FUITE_COORDONNEES:${raisons.join('|').slice(0, 180)}`,
          severite: Math.min(5, Math.max(1, severite)),
        },
      })
      .catch((e) => this.logger.warn(`FraudSignal chat non écrit : ${(e as Error).message}`));

    await this.audit.record({
      actorId: senderId,
      action: 'CHAT_MESSAGE_SUSPECT',
      entityType: 'Conversation',
      entityId: conversationId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { raisons, severite },
    });

    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    await Promise.all(
      admins.map((a) =>
        this.notifications.push(a.id, 'CHAT_ALERTE_FRAUDE', { conversationId, severite, raisons }),
      ),
    );
  }
}
