import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SalePackOrder } from '@prisma/client';
import {
  LedgerAccount,
  PaymentPurpose,
  ReceiptType,
  RECEIPT_TYPE_LABEL,
  ScoreEventReason,
  finBoost,
  transfert,
  type BuySalePackInput,
  type SalePackTaskUpdateInput,
  type SalePackView,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { ReceiptService } from '../billing/receipt.service.js';
import { PricingService } from '../billing/pricing.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScoreService } from '../reputation/score.service.js';
import { LedgerService } from '../payments/ledger.service.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../payments/providers/payment-provider.js';

type Ctx = { ip: string | null; userAgent: string | null };

/** Le pack inclut une mise en avant de cette durée. */
const BOOST_INCLUS = 'MISE_EN_AVANT_14J' as const;

@Injectable()
export class SalePackService {
  private readonly logger = new Logger(SalePackService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly receipts: ReceiptService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly score: ScoreService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  async buy(
    userId: string,
    listingId: string,
    input: BuySalePackInput,
    ctx: Ctx,
  ): Promise<{ paymentId: string; providerRef: string; montant: number }> {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, ownerId: true, status: true, transactionType: true },
    });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.ownerId !== userId) throw new ForbiddenException('Vous n’êtes pas propriétaire');
    if (listing.transactionType !== 'VENTE') {
      throw new BadRequestException('Le pack vente sécurisée ne s’applique qu’à une annonce de vente');
    }
    if (listing.status !== 'PUBLIEE') {
      throw new BadRequestException('Seule une annonce publiée peut souscrire au pack');
    }
    const enCours = await this.prisma.salePackOrder.findFirst({
      where: { listingId, status: { in: ['EN_ATTENTE_PAIEMENT', 'ACTIF'] } },
      select: { id: true },
    });
    if (enCours) throw new BadRequestException('Un pack est déjà en cours pour cette annonce');

    const montant = await this.pricing.salePackPrice();
    const reference = `pack:${listing.id}:${Date.now()}`;
    const { providerRef } = await this.provider.initiate({
      amount: montant,
      currency: 'XOF',
      operator: input.operator,
      phone: input.payerPhone,
      reference,
      purpose: PaymentPurpose.PACK_VENTE_SECURISEE,
    });

    const payment = await this.prisma.payment.create({
      data: {
        purpose: PaymentPurpose.PACK_VENTE_SECURISEE,
        provider: this.provider.name,
        providerRef,
        idempotencyKey: reference,
        operator: input.operator,
        payerPhone: input.payerPhone,
        amount: montant,
        currency: 'XOF',
        status: 'EN_ATTENTE',
        salePackOrder: { create: { listingId: listing.id, ownerId: userId, montant } },
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'PACK_VENTE_ACHAT_INITIE',
      entityType: 'Listing',
      entityId: listing.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { montant },
    });
    return { paymentId: payment.id, providerRef, montant };
  }

  async onPaid(paymentId: string, echec: boolean): Promise<void> {
    const order = await this.prisma.salePackOrder.findUnique({ where: { paymentId } });
    if (!order || order.status !== 'EN_ATTENTE_PAIEMENT') return;

    if (echec) {
      await this.prisma.$transaction([
        this.prisma.payment.update({ where: { id: paymentId }, data: { status: 'ECHOUE' } }),
        this.prisma.salePackOrder.update({ where: { id: order.id }, data: { status: 'ANNULE' } }),
      ]);
      await this.notifications.push(order.ownerId, 'PACK_VENTE_PAIEMENT_ECHOUE', {
        listingId: order.listingId,
      });
      return;
    }

    const now = new Date();
    const boostFin = finBoost(BOOST_INCLUS, now);

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'CONFIRME', settledAt: now },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `pack-encaisse:${order.id}`,
        entries: transfert(
          LedgerAccount.PSP,
          LedgerAccount.COMMISSION_MONBAIL,
          order.montant,
          'pack vente sécurisée',
        ),
        metadata: { salePackId: order.id, listingId: order.listingId },
      });
      await tx.salePackOrder.update({
        where: { id: order.id },
        data: { status: 'ACTIF', paidAt: now },
      });
      // Mise en avant incluse (sans paiement séparé).
      await tx.listingBoost.create({
        data: {
          listingId: order.listingId,
          ownerId: order.ownerId,
          offer: BOOST_INCLUS,
          montant: 0,
          status: 'ACTIF',
          startsAt: now,
          expiresAt: boostFin,
          salePackId: order.id,
        },
      });
      const listing = await tx.listing.findUnique({
        where: { id: order.listingId },
        select: { boostedUntil: true },
      });
      if (!listing?.boostedUntil || listing.boostedUntil < boostFin) {
        await tx.listing.update({
          where: { id: order.listingId },
          data: { boostedUntil: boostFin },
        });
      }
    });

    await this.receipts
      .emit({
        userId: order.ownerId,
        type: ReceiptType.PACK_VENTE_SECURISEE,
        montantTTC: order.montant,
        paymentId,
        lignes: [
          { libelle: RECEIPT_TYPE_LABEL.PACK_VENTE_SECURISEE, montantHT: order.montant },
        ],
      })
      .catch((e) => this.logger.warn(`Reçu pack non émis : ${(e as Error).message}`));

    await this.notifications.push(order.ownerId, 'PACK_VENTE_ACTIF', { listingId: order.listingId });
    await this.notifyAdmins('PACK_VENTE_A_TRAITER', { listingId: order.listingId });
  }

  async getMine(userId: string, listingId: string): Promise<SalePackView | null> {
    const order = await this.prisma.salePackOrder.findFirst({
      where: { listingId, ownerId: userId },
      orderBy: { createdAt: 'desc' },
      include: { listing: { select: { titre: true } }, boosts: { select: { expiresAt: true } } },
    });
    return order ? this.toView(order, order.listing.titre, order.boosts[0]?.expiresAt ?? null) : null;
  }

  async adminList(status?: string): Promise<SalePackView[]> {
    const rows = await this.prisma.salePackOrder.findMany({
      where: status ? { status: status as SalePackOrder['status'] } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { listing: { select: { titre: true } }, boosts: { select: { expiresAt: true } } },
    });
    return rows.map((r) => this.toView(r, r.listing.titre, r.boosts[0]?.expiresAt ?? null));
  }

  async updateTasks(
    adminId: string,
    id: string,
    input: SalePackTaskUpdateInput,
    ctx: Ctx,
  ): Promise<SalePackView> {
    const order = await this.prisma.salePackOrder.findUnique({
      where: { id },
      include: { listing: { select: { titre: true, verificationLevel: true } } },
    });
    if (!order) throw new NotFoundException('Commande introuvable');
    if (order.status === 'ANNULE' || order.status === 'EN_ATTENTE_PAIEMENT') {
      throw new BadRequestException('Cette commande n’est pas active');
    }

    const verifDevientFaite =
      input.verifFonciereStatus === 'FAIT' && order.verifFonciereStatus !== 'FAIT';

    await this.prisma.salePackOrder.update({ where: { id }, data: input });

    if (verifDevientFaite && order.listing.verificationLevel === 'NON_VERIFIE') {
      await this.prisma.listing.update({
        where: { id: order.listingId },
        data: { verificationLevel: 'DOCUMENTS_VERIFIES' },
      });
      await this.score.record(
        order.ownerId,
        ScoreEventReason.ANNONCE_VERIFIEE_SUR_PLACE,
        `pack-verif:${order.id}`,
      );
    }

    const apres = await this.prisma.salePackOrder.findUniqueOrThrow({ where: { id } });
    const termine = (s: string): boolean => s === 'FAIT' || s === 'NON_APPLICABLE';
    if (
      apres.status === 'ACTIF' &&
      termine(apres.verifFonciereStatus) &&
      termine(apres.photosProStatus)
    ) {
      await this.prisma.salePackOrder.update({
        where: { id },
        data: { status: 'TERMINE', completedAt: new Date() },
      });
      await this.notifications.push(order.ownerId, 'PACK_VENTE_TERMINE', {
        listingId: order.listingId,
      });
    }

    await this.audit.record({
      actorId: adminId,
      action: 'PACK_VENTE_TACHE_MAJ',
      entityType: 'SalePackOrder',
      entityId: id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { ...input },
    });

    const final = await this.prisma.salePackOrder.findUniqueOrThrow({
      where: { id },
      include: { listing: { select: { titre: true } }, boosts: { select: { expiresAt: true } } },
    });
    return this.toView(final, final.listing.titre, final.boosts[0]?.expiresAt ?? null);
  }

  private toView(o: SalePackOrder, titre: string, boostExpiresAt: Date | null): SalePackView {
    return {
      id: o.id,
      listingId: o.listingId,
      listingTitre: titre,
      montant: o.montant,
      status: o.status,
      verifFonciereStatus: o.verifFonciereStatus,
      verifFonciereNote: o.verifFonciereNote,
      photosProStatus: o.photosProStatus,
      photosProNote: o.photosProNote,
      boostExpiresAt: boostExpiresAt?.toISOString() ?? null,
      paidAt: o.paidAt?.toISOString() ?? null,
      completedAt: o.completedAt?.toISOString() ?? null,
      createdAt: o.createdAt.toISOString(),
    };
  }

  private async notifyAdmins(
    template: string,
    payload: Record<string, string | number | boolean>,
  ): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    await Promise.all(admins.map((a) => this.notifications.push(a.id, template, payload)));
  }
}
