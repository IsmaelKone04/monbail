import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma, SupportTicket as PrismaTicket } from '@prisma/client';
import {
  SupportTicketStatus,
  type AdminTicketUpdateInput,
  type OpenTicketInput,
  type ReplyTicketInput,
  type SupportTicketListItem,
  type SupportTicketView,
} from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';
import { AuditService } from '../common/audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Ctx = { ip: string | null; userAgent: string | null };

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  contactInfo(): { whatsapp: string; telephone: string; email: string } {
    return {
      whatsapp: this.config.get('SUPPORT_WHATSAPP_NUMBER'),
      telephone: this.config.get('SUPPORT_PHONE_NUMBER'),
      email: this.config.get('SUPPORT_EMAIL'),
    };
  }

  async open(userId: string | null, input: OpenTicketInput, ctx: Ctx): Promise<SupportTicketView> {
    if (!userId && !input.email) {
      throw new BadRequestException('Un e-mail est requis pour ouvrir un ticket sans compte');
    }
    const reference = `SUP-${randomUUID().slice(0, 5).toUpperCase()}`;
    const ticket = await this.prisma.supportTicket.create({
      data: {
        reference,
        requesterId: userId,
        email: userId ? null : input.email,
        sujet: input.sujet,
        categorie: input.categorie,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        lastReplyAt: new Date(),
        messages: {
          create: { authorId: userId, fromAgent: false, corps: input.message },
        },
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'SUPPORT_TICKET_OUVERT',
      entityType: 'SupportTicket',
      entityId: ticket.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { categorie: input.categorie },
    });
    await this.notifyAdmins('SUPPORT_NOUVEAU_TICKET', {
      reference,
      categorie: input.categorie,
      sujet: input.sujet,
    });

    return this.view(ticket.id, userId, false);
  }

  async listMine(userId: string): Promise<SupportTicketListItem[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { requesterId: userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        assignee: { select: { fullName: true } },
        requester: { select: { fullName: true } },
        _count: { select: { messages: { where: { interne: false } } } },
      },
    });
    return rows.map((r) => this.toListItem(r));
  }

  async getMine(userId: string, id: string): Promise<SupportTicketView> {
    await this.assertRequester(id, userId);
    return this.view(id, userId, false);
  }

  async reply(userId: string, id: string, input: ReplyTicketInput): Promise<SupportTicketView> {
    const ticket = await this.assertRequester(id, userId);
    if (ticket.status === SupportTicketStatus.FERME) {
      throw new BadRequestException('Ce ticket est fermé — ouvrez-en un nouveau si besoin');
    }
    await this.prisma.$transaction([
      this.prisma.supportMessage.create({
        data: { ticketId: id, authorId: userId, fromAgent: false, corps: input.message },
      }),
      this.prisma.supportTicket.update({
        where: { id },
        data: {
          lastReplyAt: new Date(),
          status:
            ticket.status === SupportTicketStatus.RESOLU
              ? SupportTicketStatus.EN_COURS
              : ticket.status === SupportTicketStatus.OUVERT
                ? SupportTicketStatus.OUVERT
                : ticket.status,
        },
      }),
    ]);
    return this.view(id, userId, false);
  }

  // ── Admin ────────────────────────────────────────────────────────────────

  async adminList(status?: SupportTicketStatus): Promise<SupportTicketListItem[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: status ? { status } : {},
      orderBy: [{ priorite: 'desc' }, { updatedAt: 'desc' }],
      include: {
        assignee: { select: { fullName: true } },
        requester: { select: { fullName: true } },
        _count: { select: { messages: { where: { interne: false } } } },
      },
    });
    return rows.map((r) => this.toListItem(r));
  }

  async adminGet(id: string): Promise<SupportTicketView> {
    await this.load(id);
    return this.view(id, null, true);
  }

  async adminUpdate(
    adminId: string,
    id: string,
    input: AdminTicketUpdateInput,
  ): Promise<SupportTicketView> {
    await this.load(id);
    const data: Prisma.SupportTicketUpdateInput = {};
    if (input.status) {
      data.status = input.status;
      if (input.status === SupportTicketStatus.RESOLU || input.status === SupportTicketStatus.FERME) {
        data.resolvedAt = new Date();
      }
    }
    if (input.priorite) data.priorite = input.priorite;
    if (input.assigneeId !== undefined) {
      data.assignee =
        input.assigneeId === null ? { disconnect: true } : { connect: { id: input.assigneeId } };
    }

    const ops: Prisma.PrismaPromise<unknown>[] = [];
    if (input.message) {
      ops.push(
        this.prisma.supportMessage.create({
          data: {
            ticketId: id,
            authorId: adminId,
            fromAgent: true,
            interne: input.interne,
            corps: input.message,
          },
        }),
      );
      if (!input.interne) data.lastReplyAt = new Date();
    }
    ops.push(this.prisma.supportTicket.update({ where: { id }, data }));
    await this.prisma.$transaction(ops);

    await this.audit.record({
      actorId: adminId,
      action: 'SUPPORT_TICKET_MAJ',
      entityType: 'SupportTicket',
      entityId: id,
      metadata: { status: input.status, priorite: input.priorite },
    });

    const ticket = await this.load(id);
    if (ticket.requesterId && input.message && !input.interne) {
      await this.notifications.push(ticket.requesterId, 'SUPPORT_REPONSE', {
        reference: ticket.reference,
      });
    }
    if (ticket.requesterId && input.status) {
      await this.notifications.push(ticket.requesterId, 'SUPPORT_STATUT', {
        reference: ticket.reference,
        status: input.status,
      });
    }
    return this.view(id, null, true);
  }

  // ── Privé ────────────────────────────────────────────────────────────────

  private async load(id: string): Promise<PrismaTicket> {
    const t = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Ticket introuvable');
    return t;
  }

  private async assertRequester(id: string, userId: string): Promise<PrismaTicket> {
    const t = await this.load(id);
    if (t.requesterId !== userId) throw new ForbiddenException('Ce ticket ne vous appartient pas');
    return t;
  }

  private async view(
    id: string,
    _viewerId: string | null,
    includeInternal: boolean,
  ): Promise<SupportTicketView> {
    const t = await this.prisma.supportTicket.findUniqueOrThrow({
      where: { id },
      include: {
        assignee: { select: { fullName: true } },
        requester: { select: { fullName: true } },
        messages: {
          where: includeInternal ? {} : { interne: false },
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { fullName: true } } },
        },
      },
    });
    return {
      id: t.id,
      reference: t.reference,
      sujet: t.sujet,
      categorie: t.categorie,
      priorite: t.priorite,
      status: t.status,
      assigneeNom: t.assignee?.fullName ?? null,
      demandeurNom: t.requester?.fullName ?? t.email ?? null,
      entityType: t.entityType,
      entityId: t.entityId,
      messages: t.messages.map((m) => ({
        id: m.id,
        corps: m.corps,
        fromAgent: m.fromAgent,
        interne: m.interne,
        auteur: m.author?.fullName ?? (m.fromAgent ? 'Support monbail' : null),
        createdAt: m.createdAt.toISOString(),
      })),
      createdAt: t.createdAt.toISOString(),
      lastReplyAt: t.lastReplyAt?.toISOString() ?? null,
    };
  }

  private toListItem(r: {
    id: string;
    reference: string;
    sujet: string;
    categorie: SupportTicketListItem['categorie'];
    priorite: SupportTicketListItem['priorite'];
    status: SupportTicketListItem['status'];
    assignee: { fullName: string } | null;
    requester: { fullName: string } | null;
    email: string | null;
    entityType: string | null;
    entityId: string | null;
    createdAt: Date;
    lastReplyAt: Date | null;
    _count: { messages: number };
  }): SupportTicketListItem {
    return {
      id: r.id,
      reference: r.reference,
      sujet: r.sujet,
      categorie: r.categorie,
      priorite: r.priorite,
      status: r.status,
      assigneeNom: r.assignee?.fullName ?? null,
      demandeurNom: r.requester?.fullName ?? r.email ?? null,
      entityType: r.entityType,
      entityId: r.entityId,
      createdAt: r.createdAt.toISOString(),
      lastReplyAt: r.lastReplyAt?.toISOString() ?? null,
      nbMessages: r._count.messages,
    };
  }

  private async notifyAdmins(template: string, payload: Prisma.InputJsonValue): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    await Promise.all(admins.map((a) => this.notifications.push(a.id, template, payload)));
  }
}
