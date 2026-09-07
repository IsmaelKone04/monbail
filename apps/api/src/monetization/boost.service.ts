import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type { ListingBoost } from '@prisma/client';
import {
  BOOST_DUREE_JOURS,
  BOOST_OFFER_LABEL,
  BoostOffer,
  PaymentPurpose,
  ReceiptType,
  RECEIPT_TYPE_LABEL,
  LedgerAccount,
  finBoost,
  transfert,
  type BoostView,
  type BuyBoostInput,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { ReceiptService } from '../billing/receipt.service.js';
import { PricingService } from '../billing/pricing.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LedgerService } from '../payments/ledger.service.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../payments/providers/payment-provider.js';

type Ctx = { ip: string | null; userAgent: string | null };

@Injectable()
export class BoostService {
  private readonly logger = new Logger(BoostService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly receipts: ReceiptService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  async buy(
    userId: string,
    listingId: string,
    input: BuyBoostInput,
    ctx: Ctx,
  ): Promise<{ paymentId: string; providerRef: string; montant: number }> {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, ownerId: true, status: true, titre: true },
    });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.ownerId !== userId) {
      throw new ForbiddenException('Vous n’êtes pas propriétaire de cette annonce');
    }
    if (listing.status !== 'PUBLIEE') {
      throw new BadRequestException('Seule une annonce publiée peut être mise en avant');
    }

    const montant = await this.pricing.boostPrice(input.offer);
    const reference = `boost:${listing.id}:${input.offer}:${Date.now()}`;
    const { providerRef } = await this.provider.initiate({
      amount: montant,
      currency: 'XOF',
      operator: input.operator,
      phone: input.payerPhone,
      reference,
      purpose: PaymentPurpose.BOOST_ANNONCE,
    });

    const payment = await this.prisma.payment.create({
      data: {
        purpose: PaymentPurpose.BOOST_ANNONCE,
        provider: this.provider.name,
        providerRef,
        idempotencyKey: reference,
        operator: input.operator,
        payerPhone: input.payerPhone,
        amount: montant,
        currency: 'XOF',
        status: 'EN_ATTENTE',
        listingBoost: {
          create: { listingId: listing.id, ownerId: userId, offer: input.offer, montant },
        },
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'BOOST_ACHAT_INITIE',
      entityType: 'Listing',
      entityId: listing.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { offer: input.offer, montant },
    });

    return { paymentId: payment.id, providerRef, montant };
  }

  /** Appelé par le webhook de paiement à la confirmation. */
  async onPaid(paymentId: string, echec: boolean): Promise<void> {
    const boost = await this.prisma.listingBoost.findUnique({
      where: { paymentId },
      include: { listing: { select: { titre: true, boostedUntil: true } } },
    });
    if (!boost || boost.status !== 'EN_ATTENTE_PAIEMENT') return;

    if (echec) {
      await this.prisma.$transaction([
        this.prisma.payment.update({ where: { id: paymentId }, data: { status: 'ECHOUE' } }),
        this.prisma.listingBoost.update({ where: { id: boost.id }, data: { status: 'ANNULE' } }),
      ]);
      await this.notifications.push(boost.ownerId, 'BOOST_PAIEMENT_ECHOUE', {
        listingId: boost.listingId,
      });
      return;
    }

    const debut = new Date();
    const fin = finBoost(boost.offer as BoostOffer, debut);

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'CONFIRME', settledAt: debut },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `boost-encaisse:${boost.id}`,
        entries: transfert(
          LedgerAccount.PSP,
          LedgerAccount.COMMISSION_MONBAIL,
          boost.montant,
          `boost ${boost.offer}`,
        ),
        metadata: { boostId: boost.id, listingId: boost.listingId },
      });
      await tx.listingBoost.update({
        where: { id: boost.id },
        data: { status: 'ACTIF', startsAt: debut, expiresAt: fin },
      });
      const actuel = boost.listing.boostedUntil;
      if (!actuel || actuel < fin) {
        await tx.listing.update({ where: { id: boost.listingId }, data: { boostedUntil: fin } });
      }
    });

    await this.receipts
      .emit({
        userId: boost.ownerId,
        type: ReceiptType.BOOST_ANNONCE,
        montantTTC: boost.montant,
        paymentId,
        lignes: [
          { libelle: `${RECEIPT_TYPE_LABEL.BOOST_ANNONCE} — ${BOOST_OFFER_LABEL[boost.offer as BoostOffer]}`, montantHT: boost.montant },
        ],
      })
      .catch((e) => this.logger.warn(`Reçu boost non émis : ${(e as Error).message}`));

    await this.notifications.push(boost.ownerId, 'BOOST_ACTIF', {
      listingId: boost.listingId,
      expiresAt: fin.toISOString(),
    });
  }

  async listMine(userId: string): Promise<BoostView[]> {
    const rows = await this.prisma.listingBoost.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'desc' },
      include: { listing: { select: { titre: true } } },
    });
    return rows.map((r) => this.toView(r, r.listing.titre));
  }

  async adminList(): Promise<BoostView[]> {
    const rows = await this.prisma.listingBoost.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { listing: { select: { titre: true } } },
    });
    return rows.map((r) => this.toView(r, r.listing.titre));
  }

  /** Expire les boosts arrivés à échéance et recalcule `Listing.boostedUntil`. */
  @Interval('boost-expiry', 60_000)
  async sweepExpired(): Promise<void> {
    const now = new Date();
    const expires = await this.prisma.listingBoost.findMany({
      where: { status: 'ACTIF', expiresAt: { lt: now } },
      select: { id: true, listingId: true },
    });
    for (const b of expires) {
      await this.prisma.listingBoost.update({ where: { id: b.id }, data: { status: 'EXPIRE' } });
      const restants = await this.prisma.listingBoost.findMany({
        where: { listingId: b.listingId, status: 'ACTIF', expiresAt: { gt: now } },
        orderBy: { expiresAt: 'desc' },
        take: 1,
        select: { expiresAt: true },
      });
      await this.prisma.listing.update({
        where: { id: b.listingId },
        data: { boostedUntil: restants[0]?.expiresAt ?? null },
      });
    }
    if (expires.length > 0) this.logger.log(`${expires.length} boost(s) expiré(s)`);
  }

  private toView(r: ListingBoost, titre: string): BoostView {
    return {
      id: r.id,
      listingId: r.listingId,
      listingTitre: titre,
      offer: r.offer as BoostOffer,
      offreLibelle: BOOST_OFFER_LABEL[r.offer as BoostOffer],
      montant: r.montant,
      status: r.status,
      startsAt: r.startsAt?.toISOString() ?? null,
      expiresAt: r.expiresAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    };
  }

  offres(): Array<{ offer: BoostOffer; libelle: string; dureeJours: number }> {
    return (Object.keys(BOOST_DUREE_JOURS) as BoostOffer[]).map((offer) => ({
      offer,
      libelle: BOOST_OFFER_LABEL[offer],
      dureeJours: BOOST_DUREE_JOURS[offer],
    }));
  }
}
