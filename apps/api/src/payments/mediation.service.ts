import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Dispute, Prisma } from '@prisma/client';
import { analyserMessageChat, type MediationThread, type PostMediationMessageInput } from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Ctx = { ip: string | null; userAgent: string | null };

/** Vue normalisée des deux parties, quel que soit le flux de séquestre. */
interface PartiesEscrow {
  id: string;
  locataireId: string;
  proprietaireId: string;
}

/**
 * Fil de médiation adossé à un litige de séquestre. Les parties et le médiateur
 * (admin) échangent avant l'arbitrage. Ne modifie jamais les fonds ni la machine
 * à états du séquestre — seulement `DisputeStatus` OUVERT → INSTRUCTION.
 *
 * Généralisé (M24) à la location **et** la location-vente : `Dispute` porte
 * désormais deux FK nullables (`escrowId` / `locationVenteEscrowId`), `load()`
 * détecte le flux d'origine et normalise les deux parties. La vente et la
 * courte durée ne sont volontairement pas rebranchées ici dans ce même jalon.
 */
@Injectable()
export class MediationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async thread(userId: string, escrowId: string, isAdmin: boolean): Promise<MediationThread> {
    const { escrow, dispute } = await this.load(escrowId);
    this.assertAccess(escrow, userId, isAdmin);

    const [ouvreur, messages] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: dispute.openedById }, select: { fullName: true } }),
      this.prisma.disputeMessage.findMany({
        where: { disputeId: dispute.id },
        orderBy: { createdAt: 'asc' },
        include: { author: { select: { fullName: true } } },
      }),
    ]);

    return {
      disputeId: dispute.id,
      escrowId: escrow.id,
      status: dispute.status,
      motif: dispute.motif,
      description: dispute.description,
      ouvertPar: ouvreur?.fullName ?? '—',
      ouvertLe: dispute.createdAt.toISOString(),
      messages: messages.map((m) => ({
        id: m.id,
        corps: m.corps,
        fromMediateur: m.fromMediateur,
        auteur: m.author.fullName,
        createdAt: m.createdAt.toISOString(),
      })),
      decision: dispute.decision,
      motivation: dispute.motivation,
    };
  }

  async postMessage(
    userId: string,
    escrowId: string,
    input: PostMediationMessageInput,
    isAdmin: boolean,
    ctx: Ctx,
  ): Promise<MediationThread> {
    const { escrow, dispute } = await this.load(escrowId);
    this.assertAccess(escrow, userId, isAdmin);
    if (dispute.status === 'CLOS') {
      throw new ForbiddenException('Ce litige est clos');
    }

    // Anti-fuite : on masque les coordonnées comme dans le chat.
    const analyse = analyserMessageChat(input.message);

    await this.prisma.$transaction(async (tx) => {
      await tx.disputeMessage.create({
        data: {
          disputeId: dispute.id,
          authorId: userId,
          fromMediateur: isAdmin,
          corps: analyse.texteMasque,
        },
      });
      if (dispute.status === 'OUVERT') {
        await tx.dispute.update({ where: { id: dispute.id }, data: { status: 'INSTRUCTION' } });
      }
    });

    await this.audit.record({
      actorId: userId,
      action: 'MEDIATION_MESSAGE',
      entityType: 'Dispute',
      entityId: dispute.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    // Notifie les autres intervenants.
    const destinataires = new Set<string>([escrow.locataireId, escrow.proprietaireId]);
    destinataires.delete(userId);
    if (dispute.arbitreId && dispute.arbitreId !== userId) destinataires.add(dispute.arbitreId);
    for (const d of destinataires) {
      await this.notifications.push(d, 'MEDIATION_MESSAGE', { escrowId: escrow.id });
    }
    if (!isAdmin) {
      await this.notifyAdmins('MEDIATION_MESSAGE_PARTIE', { escrowId: escrow.id });
    }

    return this.thread(userId, escrowId, isAdmin);
  }

  private async load(escrowId: string): Promise<{ escrow: PartiesEscrow; dispute: Dispute }> {
    const [location, locationVente] = await Promise.all([
      this.prisma.escrowTransaction.findUnique({ where: { id: escrowId } }),
      this.prisma.locationVenteTransaction.findUnique({ where: { id: escrowId } }),
    ]);
    if (location) {
      const dispute = await this.prisma.dispute.findUnique({ where: { escrowId } });
      if (!dispute) throw new NotFoundException('Aucun litige sur ce séquestre');
      return {
        escrow: { id: location.id, locataireId: location.locataireId, proprietaireId: location.proprietaireId },
        dispute,
      };
    }
    if (locationVente) {
      const dispute = await this.prisma.dispute.findUnique({
        where: { locationVenteEscrowId: escrowId },
      });
      if (!dispute) throw new NotFoundException('Aucun litige sur ce séquestre');
      return {
        escrow: {
          id: locationVente.id,
          locataireId: locationVente.acheteurLocataireId,
          proprietaireId: locationVente.bailleurId,
        },
        dispute,
      };
    }
    throw new NotFoundException('Séquestre introuvable');
  }

  private assertAccess(escrow: PartiesEscrow, userId: string, isAdmin: boolean): void {
    if (isAdmin) return;
    if (userId !== escrow.locataireId && userId !== escrow.proprietaireId) {
      throw new ForbiddenException('Vous n’êtes pas partie à ce litige');
    }
  }

  private async notifyAdmins(template: string, payload: Prisma.InputJsonValue): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    await Promise.all(admins.map((a) => this.notifications.push(a.id, template, payload)));
  }
}
