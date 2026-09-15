import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LocationVenteTransaction } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  LedgerAccount,
  ListingStatus,
  LocationVenteEscrowState,
  LocationVenteEvenement,
  ReceiptType,
  ScoreEventReason,
  TransactionType,
  TransitionLocationVenteInvalide,
  UserRole,
  appliquerTransitionLocationVente,
  calculerEcheanceLocationVente,
  calculerLiberationOptionLevee,
  calculerOuvertureLocationVente,
  echeanceLocationVenteValide,
  transfert,
  type AnnulerLocationVenteInput,
  type ArbitrageLocationVenteInput,
  type ConfirmEntreeLocationVenteInput,
  type ConstaterOptionExpireeInput,
  type FundLocationVenteEscrowInput,
  type LeverOptionInput,
  type LocationVenteDetail,
  type MarquerActeNotarieLocationVenteInput,
  type MobileMoneyOperator,
  type OpenLitigeLocationVenteInput,
  type PayerEcheanceLocationVenteInput,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { AppConfigService } from '../config/config.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ReceiptService } from '../billing/receipt.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScoreService } from '../reputation/score.service.js';
import { LedgerService } from './ledger.service.js';
import { donneesVersement, MOTIF_VERSEMENT_SANS_COMPTE_MM } from './payout-record.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './providers/payment-provider.js';

type Ctx = { ip: string | null; userAgent: string | null };

/** Contrat partagé avec le web (voir `@monbail/domain`). */
export type LocationVenteEscrowView = LocationVenteDetail;

function moisPlusTard(depuis: Date, mois: number): Date {
  const d = new Date(depuis);
  d.setMonth(d.getMonth() + mois);
  return d;
}

/**
 * Séquestre **location-vente** (bail avec option d'achat). Entrée adossée à la
 * location classique (avance + caution, aucune commission prélevée dessus) ;
 * chaque échéance mensuelle, déclenchée manuellement par l'acheteur-locataire
 * (pas de cron), crédite une part disclosée vers le prix d'achat convenu —
 * détenue en séquestre — et verse le reste net au bailleur, commission
 * comprise. Sortie adossée à la vente (acte notarié constaté par un admin) si
 * l'option est levée ; sinon le crédit accumulé est **acquis au bailleur**
 * (non remboursé), à l'expiration du délai ou en cas d'annulation.
 */
@Injectable()
export class LocationVenteEscrowService {
  private readonly logger = new Logger(LocationVenteEscrowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly score: ScoreService,
    private readonly receipts: ReceiptService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  // ── Ouverture ─────────────────────────────────────────────────────────────

  async open(userId: string, listingId: string, ctx: Ctx): Promise<LocationVenteEscrowView> {
    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.transactionType !== TransactionType.LOCATION_VENTE) {
      throw new BadRequestException('Cette annonce n’est pas une location-vente');
    }
    if (listing.status !== ListingStatus.PUBLIEE) {
      throw new ConflictException('Cette annonce n’est pas disponible');
    }
    if (listing.ownerId === userId) {
      throw new ForbiddenException('Vous ne pouvez pas réserver votre propre annonce');
    }
    if (
      listing.loyerMensuel == null ||
      listing.avanceDemandee == null ||
      listing.cautionDemandee == null ||
      listing.prixConvenu == null ||
      listing.partAchatPourcentage == null ||
      listing.dureeOptionMois == null
    ) {
      throw new BadRequestException('L’annonce ne précise pas les conditions de location-vente');
    }

    const dejaEnCours = await this.prisma.locationVenteTransaction.findFirst({
      where: {
        listingId,
        acheteurLocataireId: userId,
        state: {
          notIn: [LocationVenteEscrowState.CLOTUREE, LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE],
        },
      },
      select: { id: true },
    });
    if (dejaEnCours) {
      throw new ConflictException('Un séquestre est déjà en cours pour cette annonce');
    }

    const b = calculerOuvertureLocationVente({
      loyerMensuel: listing.loyerMensuel,
      avanceDemandee: listing.avanceDemandee,
      cautionDemandee: listing.cautionDemandee,
      fraisServiceFixe: this.config.get('LOCATION_VENTE_SERVICE_FEE'),
    });

    const escrow = await this.prisma.locationVenteTransaction.create({
      data: {
        listingId,
        acheteurLocataireId: userId,
        bailleurId: listing.ownerId,
        state: LocationVenteEscrowState.INITIEE,
        loyerMensuel: listing.loyerMensuel,
        avance: b.montantAvance,
        caution: b.montantCaution,
        fraisService: b.fraisService,
        prixConvenu: listing.prixConvenu,
        partAchatPourcentage: listing.partAchatPourcentage,
        dureeOptionMois: listing.dureeOptionMois,
        currency: this.config.get('PAYMENT_CURRENCY'),
        events: {
          create: {
            fromState: LocationVenteEscrowState.INITIEE,
            toState: LocationVenteEscrowState.INITIEE,
            evenement: LocationVenteEvenement.DEPOT_INITIE,
            actorId: userId,
          },
        },
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_OUVERTE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { listingId, totalADeposer: b.totalADeposer },
    });
    await this.notifications.push(listing.ownerId, 'LOCATION_VENTE_OUVERTE', { locationVenteEscrowId: escrow.id });

    return this.view(userId, escrow.id);
  }

  // ── Dépôt initial (avance + caution + frais) ──────────────────────────────

  async fund(
    userId: string,
    input: FundLocationVenteEscrowInput,
    ctx: Ctx,
  ): Promise<{ paymentId: string; providerRef: string; state: LocationVenteEscrowState; redirectUrl?: string }> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.acheteurLocataireId !== userId) {
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    }
    if (escrow.state !== LocationVenteEscrowState.INITIEE) {
      throw new ConflictException(`Le dépôt n’est pas possible depuis l’état ${escrow.state}`);
    }

    const totalADeposer = escrow.avance + escrow.caution + escrow.fraisService;
    const idempotencyKey = `location-vente-fund:${escrow.id}`;
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey } });
    if (existing && existing.status === 'EN_ATTENTE') {
      return { paymentId: existing.id, providerRef: existing.providerRef ?? '', state: escrow.state };
    }

    const paymentId = randomUUID();
    const init = await this.provider.initiate({
      amount: totalADeposer,
      currency: escrow.currency,
      operator: input.operator,
      phone: input.payerPhone,
      reference: paymentId,
      purpose: 'DEPOT_SEQUESTRE',
    });

    await this.prisma.$transaction(async (tx) => {
      await this.lockAndTransition(tx, escrow.id, LocationVenteEscrowState.PAIEMENT_EN_ATTENTE, {
        evenement: LocationVenteEvenement.DEPOT_INITIE,
        actorId: userId,
      });
      await tx.payment.create({
        data: {
          id: paymentId,
          locationVenteEscrowId: escrow.id,
          purpose: 'DEPOT_SEQUESTRE',
          provider: this.provider.name,
          providerRef: init.providerRef,
          idempotencyKey,
          operator: input.operator,
          payerPhone: input.payerPhone,
          amount: totalADeposer,
          currency: escrow.currency,
          status: 'EN_ATTENTE',
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_DEPOT_INITIE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { paymentId, montant: totalADeposer, operateur: input.operator },
    });

    return {
      paymentId,
      providerRef: init.providerRef,
      state: LocationVenteEscrowState.PAIEMENT_EN_ATTENTE,
      redirectUrl: init.redirectUrl,
    };
  }

  // ── Confirmations issues des webhooks ─────────────────────────────────────

  async onDepositConfirmed(paymentId: string, reportedAmount: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || !payment.locationVenteEscrowId) return;
      if (payment.status === 'CONFIRME') return;

      const escrow = await this.lockRow(tx, payment.locationVenteEscrowId);
      if (escrow.state !== LocationVenteEscrowState.PAIEMENT_EN_ATTENTE) return;

      if (reportedAmount !== payment.amount) {
        await tx.payment.update({
          where: { id: paymentId },
          data: { failureReason: `montant incohérent : ${reportedAmount} ≠ ${payment.amount}` },
        });
        this.logger.error(
          `Location-vente ${escrow.id} : montant webhook ${reportedAmount} ≠ attendu ${payment.amount} — mise en revue`,
        );
        await this.audit.record({
          action: 'LOCATION_VENTE_MONTANT_INCOHERENT',
          entityType: 'LocationVenteTransaction',
          entityId: escrow.id,
          metadata: { paymentId, reportedAmount, expected: payment.amount },
        });
        return;
      }

      const total = escrow.avance + escrow.caution + escrow.fraisService;
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'CONFIRME', settledAt: new Date() },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `location-vente-secure:${escrow.id}`,
        locationVenteEscrowId: escrow.id,
        entries: transfert(LedgerAccount.PSP, LedgerAccount.SEQUESTRE, total, 'dépôt séquestre location-vente'),
        metadata: { paymentId },
      });
      await this.applyTransition(tx, escrow, LocationVenteEscrowState.FONDS_SECURISES, {
        evenement: LocationVenteEvenement.PAIEMENT_CONFIRME,
      });
      await tx.locationVenteTransaction.update({
        where: { id: escrow.id },
        data: { fondsSecurisesAt: new Date() },
      });
      await tx.listing.update({
        where: { id: escrow.listingId },
        data: { status: ListingStatus.RESERVEE },
      });
    });

    const e = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { locationVenteEscrow: true },
    });
    if (e?.locationVenteEscrow) {
      const esc = e.locationVenteEscrow;
      await this.notifications.push(esc.acheteurLocataireId, 'LOCATION_VENTE_FONDS_SECURISES', {
        locationVenteEscrowId: esc.id,
      });
      await this.notifications.push(esc.bailleurId, 'LOCATION_VENTE_FONDS_SECURISES', {
        locationVenteEscrowId: esc.id,
      });
    }
  }

  async onDepositFailed(paymentId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || !payment.locationVenteEscrowId || payment.status !== 'EN_ATTENTE') return;
      const escrow = await this.lockRow(tx, payment.locationVenteEscrowId);
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'ECHOUE', failureReason: reason },
      });
      if (escrow.state === LocationVenteEscrowState.PAIEMENT_EN_ATTENTE) {
        await this.applyTransition(tx, escrow, LocationVenteEscrowState.INITIEE, {
          evenement: LocationVenteEvenement.PAIEMENT_ECHOUE,
        });
      }
    });
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { locationVenteEscrow: true },
    });
    if (p?.locationVenteEscrow) {
      await this.notifications.push(p.locationVenteEscrow.acheteurLocataireId, 'LOCATION_VENTE_PAIEMENT_ECHOUE', {
        locationVenteEscrowId: p.locationVenteEscrow.id,
        raison: reason,
      });
    }
  }

  /** Versement sortant (libération / remboursement) confirmé par le PSP. */
  async onPayoutConfirmed(paymentId: string, kind: 'payout' | 'refund'): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { locationVenteEscrow: true },
    });
    if (!payment || payment.status !== 'EN_ATTENTE') return;

    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: kind === 'refund' ? 'REMBOURSE' : 'CONFIRME', settledAt: new Date() },
    });

    if (kind === 'refund' && payment.locationVenteEscrow) {
      await this.prisma.$transaction(async (tx) => {
        const escrow = await this.lockRow(tx, payment.locationVenteEscrow!.id);
        if (escrow.state !== LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE) return;
        await this.applyTransition(tx, escrow, LocationVenteEscrowState.CLOTUREE, {
          evenement: LocationVenteEvenement.CLOTURE,
        });
        await tx.locationVenteTransaction.update({
          where: { id: escrow.id },
          data: { clotureeAt: new Date() },
        });
        await tx.listing.update({
          where: { id: escrow.listingId },
          data: { status: ListingStatus.PUBLIEE },
        });
      });
      await this.notifications.push(payment.locationVenteEscrow.acheteurLocataireId, 'LOCATION_VENTE_REMBOURSEE', {
        locationVenteEscrowId: payment.locationVenteEscrow.id,
      });
    }
  }

  async onPayoutFailed(paymentId: string, reason: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.status !== 'EN_ATTENTE') return;
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'ECHOUE', failureReason: reason.slice(0, 500) },
    });
    await this.audit.record({
      action: 'LOCATION_VENTE_VERSEMENT_ECHEC',
      entityType: 'Payment',
      entityId: paymentId,
      metadata: {
        purpose: payment.purpose,
        montant: payment.amount,
        locationVenteEscrowId: payment.locationVenteEscrowId,
        reason,
      },
    });
    await this.notifyAdmins('ADMIN_VERSEMENT_ECHEC', {
      paymentId,
      purpose: payment.purpose,
      montant: payment.amount,
      motif: reason,
    });
    this.logger.error(
      `Versement location-vente ${paymentId} (${payment.purpose}) en échec : ${reason} — à régulariser`,
    );
  }

  private async signalerVersementSansCompteMM(args: {
    paymentId: string;
    purpose: string;
    montant: number;
    contexte: string;
  }): Promise<void> {
    await this.audit.record({
      action: 'LOCATION_VENTE_VERSEMENT_SANS_COMPTE_MM',
      entityType: 'Payment',
      entityId: args.paymentId,
      metadata: { purpose: args.purpose, montant: args.montant, contexte: args.contexte },
    });
    await this.notifyAdmins('ADMIN_VERSEMENT_ECHEC', {
      paymentId: args.paymentId,
      purpose: args.purpose,
      montant: args.montant,
      motif: MOTIF_VERSEMENT_SANS_COMPTE_MM,
    });
    this.logger.error(
      `Versement location-vente ${args.paymentId} (${args.purpose}) sans coordonnées Mobile Money (${args.contexte}) — à régulariser`,
    );
  }

  // ── Confirmation d'entrée par l'acheteur-locataire ────────────────────────

  async confirmEntree(
    userId: string,
    input: ConfirmEntreeLocationVenteInput,
    ctx: Ctx,
  ): Promise<LocationVenteEscrowView> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.acheteurLocataireId !== userId) {
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    }
    if (escrow.state !== LocationVenteEscrowState.FONDS_SECURISES) {
      throw new ConflictException(`Confirmation impossible depuis l’état ${escrow.state}`);
    }

    if (input.conforme) {
      const beneficiaire = await this.beneficiairePayout(escrow.bailleurId);
      const payoutId = randomUUID();
      const init = beneficiaire
        ? await this.provider.initiate({
            amount: escrow.avance,
            currency: escrow.currency,
            operator: beneficiaire.operator,
            phone: beneficiaire.phone,
            reference: payoutId,
            purpose: 'LIBERATION_BAILLEUR',
            payout: true,
          })
        : { providerRef: '' };

      await this.prisma.$transaction(async (tx) => {
        const locked = await this.lockRow(tx, escrow.id);
        if (locked.state !== LocationVenteEscrowState.FONDS_SECURISES) {
          throw new ConflictException('Séquestre déjà avancé');
        }
        await this.ledger.postEntries(tx, {
          idempotencyKey: `location-vente-release:${escrow.id}`,
          locationVenteEscrowId: escrow.id,
          entries: [
            ...transfert(LedgerAccount.SEQUESTRE, LedgerAccount.BAILLEUR, escrow.avance, 'avance nette bailleur'),
            ...transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.COMMISSION_MONBAIL,
              escrow.fraisService,
              'frais de service',
            ),
          ].filter((e) => e.amountXof > 0),
        });
        const bailActifAt = new Date();
        await this.applyTransition(tx, locked, LocationVenteEscrowState.BAIL_ACTIF, {
          evenement: LocationVenteEvenement.ENTREE_CONFIRMEE,
          actorId: userId,
          payload: { commentaire: input.commentaire },
        });
        await tx.locationVenteTransaction.update({
          where: { id: escrow.id },
          data: { bailActifAt, dateLimiteOption: moisPlusTard(bailActifAt, escrow.dureeOptionMois) },
        });
        await tx.deposit.upsert({
          where: { locationVenteEscrowId: escrow.id },
          create: { locationVenteEscrowId: escrow.id, montant: escrow.caution, currency: escrow.currency },
          update: {},
        });
        await tx.payment.create({
          data: donneesVersement({
            id: payoutId,
            purpose: 'LIBERATION_BAILLEUR',
            provider: this.provider.name,
            idempotencyKey: `location-vente-payout-entree:${escrow.id}`,
            amount: escrow.avance,
            currency: escrow.currency,
            providerRef: init.providerRef,
            beneficiaire,
            cible: { locationVenteEscrowId: escrow.id },
          }),
        });
        await tx.listing.update({
          where: { id: escrow.listingId },
          data: { status: ListingStatus.LOUEE },
        });
      });

      await this.audit.record({
        actorId: userId,
        action: 'LOCATION_VENTE_ENTREE_CONFORME',
        entityType: 'LocationVenteTransaction',
        entityId: escrow.id,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      await this.notifications.push(escrow.bailleurId, 'LOCATION_VENTE_BAIL_ACTIF', {
        locationVenteEscrowId: escrow.id,
      });
      if (escrow.fraisService > 0) {
        await this.receipts
          .emit({
            userId: escrow.bailleurId,
            type: ReceiptType.COMMISSION_SEQUESTRE_LOCATION_VENTE,
            montantTTC: escrow.fraisService,
            escrowId: escrow.id,
            lignes: [{ libelle: 'Frais de service (entrée)', montantHT: escrow.fraisService }],
          })
          .catch((e) => this.logger.warn(`Reçu frais de service non émis : ${(e as Error).message}`));
      }
      if (!beneficiaire) {
        await this.signalerVersementSansCompteMM({
          paymentId: payoutId,
          purpose: 'LIBERATION_BAILLEUR',
          montant: escrow.avance,
          contexte: `location-vente ${escrow.id}`,
        });
      }
      return this.view(userId, escrow.id);
    }

    // Non conforme → remboursement intégral de l'acheteur-locataire.
    const deposit = await this.prisma.payment.findFirst({
      where: { locationVenteEscrowId: escrow.id, purpose: 'DEPOT_SEQUESTRE', status: 'CONFIRME' },
      orderBy: { settledAt: 'desc' },
    });
    const total = escrow.avance + escrow.caution + escrow.fraisService;
    const refundId = randomUUID();
    const init =
      deposit?.operator && deposit.payerPhone
        ? await this.provider.initiate({
            amount: total,
            currency: escrow.currency,
            operator: deposit.operator,
            phone: deposit.payerPhone,
            reference: refundId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== LocationVenteEscrowState.FONDS_SECURISES) {
        throw new ConflictException('Séquestre déjà avancé');
      }
      await this.ledger.postEntries(tx, {
        idempotencyKey: `location-vente-refund:${escrow.id}`,
        locationVenteEscrowId: escrow.id,
        entries: transfert(
          LedgerAccount.SEQUESTRE,
          LedgerAccount.LOCATAIRE,
          total,
          'remboursement acheteur-locataire (bien non conforme)',
        ),
        metadata: { commentaire: input.commentaire },
      });
      await this.applyTransition(tx, locked, LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE, {
        evenement: LocationVenteEvenement.BIEN_NON_CONFORME,
        actorId: userId,
        payload: { commentaire: input.commentaire },
      });
      await tx.payment.create({
        data: {
          id: refundId,
          locationVenteEscrowId: escrow.id,
          purpose: 'REMBOURSEMENT',
          provider: this.provider.name,
          providerRef: init.providerRef,
          idempotencyKey: `location-vente-refund-payout:${escrow.id}`,
          operator: deposit?.operator ?? null,
          payerPhone: deposit?.payerPhone ?? null,
          amount: total,
          currency: escrow.currency,
          status: 'EN_ATTENTE',
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_ENTREE_NON_CONFORME',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    await this.notifications.push(escrow.bailleurId, 'LOCATION_VENTE_NON_CONFORME', {
      locationVenteEscrowId: escrow.id,
    });
    return this.view(userId, escrow.id);
  }

  // ── Échéances mensuelles (déclenchées par l'acheteur-locataire) ───────────

  async payerEcheance(
    userId: string,
    input: PayerEcheanceLocationVenteInput,
    ctx: Ctx,
  ): Promise<{ paymentId: string; providerRef: string; redirectUrl?: string }> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.acheteurLocataireId !== userId) {
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    }
    if (escrow.state !== LocationVenteEscrowState.BAIL_ACTIF) {
      throw new ConflictException(`Aucune échéance possible depuis l’état ${escrow.state}`);
    }
    const b = this.echeanceBreakdown(escrow);
    if (!echeanceLocationVenteValide(b)) {
      throw new BadRequestException('Échéance invalide — contactez le support');
    }

    const idempotencyKey = `location-vente-echeance:${escrow.id}:${escrow.nombreEcheancesPayees + 1}`;
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey } });
    if (existing && existing.status === 'EN_ATTENTE') {
      return { paymentId: existing.id, providerRef: existing.providerRef ?? '' };
    }

    const paymentId = randomUUID();
    const init = await this.provider.initiate({
      amount: escrow.loyerMensuel,
      currency: escrow.currency,
      operator: input.operator,
      phone: input.payerPhone,
      reference: paymentId,
      purpose: 'LOYER_MENSUEL',
    });

    await this.prisma.payment.create({
      data: {
        id: paymentId,
        locationVenteEscrowId: escrow.id,
        purpose: 'LOYER_MENSUEL',
        provider: this.provider.name,
        providerRef: init.providerRef,
        idempotencyKey,
        operator: input.operator,
        payerPhone: input.payerPhone,
        amount: escrow.loyerMensuel,
        currency: escrow.currency,
        status: 'EN_ATTENTE',
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_ECHEANCE_INITIEE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { paymentId, montant: escrow.loyerMensuel, numero: escrow.nombreEcheancesPayees + 1 },
    });

    return { paymentId, providerRef: init.providerRef, redirectUrl: init.redirectUrl };
  }

  async onEcheanceConfirmee(paymentId: string, reportedAmount: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || !payment.locationVenteEscrowId) return;
      if (payment.status === 'CONFIRME') return;

      const escrow = await this.lockRow(tx, payment.locationVenteEscrowId);
      if (escrow.state !== LocationVenteEscrowState.BAIL_ACTIF) return;

      if (reportedAmount !== payment.amount) {
        await tx.payment.update({
          where: { id: paymentId },
          data: { failureReason: `montant incohérent : ${reportedAmount} ≠ ${payment.amount}` },
        });
        this.logger.error(
          `Échéance location-vente ${escrow.id} : montant webhook ${reportedAmount} ≠ attendu ${payment.amount} — mise en revue`,
        );
        return;
      }

      const b = this.echeanceBreakdown(escrow);
      const beneficiaire = await this.beneficiairePayout(escrow.bailleurId);
      const payoutId = randomUUID();
      const init =
        beneficiaire && b.netProprietaire > 0
          ? await this.provider.initiate({
              amount: b.netProprietaire,
              currency: escrow.currency,
              operator: beneficiaire.operator,
              phone: beneficiaire.phone,
              reference: payoutId,
              purpose: 'LIBERATION_BAILLEUR',
              payout: true,
            })
          : { providerRef: '' };

      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'CONFIRME', settledAt: new Date() },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `location-vente-echeance-settle:${paymentId}`,
        locationVenteEscrowId: escrow.id,
        entries: [
          ...transfert(LedgerAccount.PSP, LedgerAccount.SEQUESTRE, b.loyerMensuel, 'échéance location-vente'),
          ...transfert(LedgerAccount.SEQUESTRE, LedgerAccount.BAILLEUR, b.netProprietaire, 'net bailleur — échéance'),
          ...transfert(
            LedgerAccount.SEQUESTRE,
            LedgerAccount.COMMISSION_MONBAIL,
            b.commission,
            'commission — échéance',
          ),
        ].filter((e) => e.amountXof > 0),
        metadata: { paymentId, creditAchat: b.creditAchat },
      });
      const nombreEcheancesPayees = escrow.nombreEcheancesPayees + 1;
      await tx.locationVenteTransaction.update({
        where: { id: escrow.id },
        data: {
          montantCreditAchatAccumule: escrow.montantCreditAchatAccumule + b.creditAchat,
          nombreEcheancesPayees,
        },
      });
      await this.applyTransition(tx, escrow, LocationVenteEscrowState.BAIL_ACTIF, {
        evenement: LocationVenteEvenement.ECHEANCE_PAYEE,
        payload: { numero: nombreEcheancesPayees, creditAchat: b.creditAchat, commission: b.commission },
      });
      if (b.netProprietaire > 0) {
        await tx.payment.create({
          data: donneesVersement({
            id: payoutId,
            purpose: 'LIBERATION_BAILLEUR',
            provider: this.provider.name,
            idempotencyKey: `location-vente-echeance-payout:${paymentId}`,
            amount: b.netProprietaire,
            currency: escrow.currency,
            providerRef: init.providerRef,
            beneficiaire,
            cible: { locationVenteEscrowId: escrow.id },
          }),
        });
      }
      if (!beneficiaire && b.netProprietaire > 0) {
        await this.signalerVersementSansCompteMM({
          paymentId: payoutId,
          purpose: 'LIBERATION_BAILLEUR',
          montant: b.netProprietaire,
          contexte: `échéance location-vente ${escrow.id}`,
        });
      }
      if (b.commission > 0) {
        await this.receipts
          .emit({
            userId: escrow.bailleurId,
            type: ReceiptType.COMMISSION_SEQUESTRE_LOCATION_VENTE,
            montantTTC: b.commission,
            paymentId,
            lignes: [{ libelle: `Commission — échéance n°${nombreEcheancesPayees}`, montantHT: b.commission }],
          })
          .catch((e) => this.logger.warn(`Reçu commission échéance non émis : ${(e as Error).message}`));
      }
    });

    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { locationVenteEscrow: true },
    });
    if (p?.locationVenteEscrow) {
      const esc = p.locationVenteEscrow;
      await this.notifications.push(esc.acheteurLocataireId, 'LOCATION_VENTE_ECHEANCE_PAYEE', {
        locationVenteEscrowId: esc.id,
      });
      await this.notifications.push(esc.bailleurId, 'LOCATION_VENTE_ECHEANCE_PAYEE', {
        locationVenteEscrowId: esc.id,
      });
    }
  }

  async onEcheanceEchouee(paymentId: string, reason: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { locationVenteEscrow: true },
    });
    if (!payment || payment.status !== 'EN_ATTENTE') return;
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'ECHOUE', failureReason: reason },
    });
    if (payment.locationVenteEscrow) {
      await this.notifications.push(payment.locationVenteEscrow.acheteurLocataireId, 'LOCATION_VENTE_ECHEANCE_ECHOUEE', {
        locationVenteEscrowId: payment.locationVenteEscrow.id,
        raison: reason,
      });
    }
  }

  // ── Option d'achat ─────────────────────────────────────────────────────────

  async leverOption(userId: string, input: LeverOptionInput, ctx: Ctx): Promise<LocationVenteEscrowView> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.acheteurLocataireId !== userId) {
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    }
    if (escrow.state !== LocationVenteEscrowState.BAIL_ACTIF) {
      throw new ConflictException(`Option impossible à lever depuis l’état ${escrow.state}`);
    }
    if (escrow.dateLimiteOption && escrow.dateLimiteOption.getTime() < Date.now()) {
      throw new ConflictException('Le délai de l’option d’achat est dépassé');
    }

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== LocationVenteEscrowState.BAIL_ACTIF) {
        throw new ConflictException('Séquestre déjà avancé');
      }
      await this.applyTransition(tx, locked, LocationVenteEscrowState.OPTION_LEVEE, {
        evenement: LocationVenteEvenement.OPTION_LEVEE,
        actorId: userId,
      });
      await tx.locationVenteTransaction.update({
        where: { id: escrow.id },
        data: { optionLeveeAt: new Date() },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_OPTION_LEVEE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    await this.notifications.push(escrow.bailleurId, 'LOCATION_VENTE_OPTION_LEVEE', {
      locationVenteEscrowId: escrow.id,
    });
    return this.view(userId, escrow.id);
  }

  /** Un administrateur constate la signature de l'acte notarié (option levée → vente conclue). */
  async marquerActeNotarie(
    adminId: string,
    input: MarquerActeNotarieLocationVenteInput,
    ctx: Ctx,
  ): Promise<LocationVenteEscrowView> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.state !== LocationVenteEscrowState.OPTION_LEVEE) {
      throw new ConflictException(`L’acte ne peut être constaté depuis l’état ${escrow.state}`);
    }

    const b = calculerLiberationOptionLevee({
      prixConvenu: escrow.prixConvenu,
      montantCreditAchatAccumule: escrow.montantCreditAchatAccumule,
    });
    const beneficiaire = b.montantLibereVendeur > 0 ? await this.beneficiairePayout(escrow.bailleurId) : null;
    const payoutId = randomUUID();
    const init =
      beneficiaire && b.montantLibereVendeur > 0
        ? await this.provider.initiate({
            amount: b.montantLibereVendeur,
            currency: escrow.currency,
            operator: beneficiaire.operator,
            phone: beneficiaire.phone,
            reference: payoutId,
            purpose: 'LIBERATION_VENDEUR',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== LocationVenteEscrowState.OPTION_LEVEE) {
        throw new ConflictException('Séquestre déjà avancé');
      }
      await this.applyTransition(tx, locked, LocationVenteEscrowState.ACTE_NOTARIE, {
        evenement: LocationVenteEvenement.ACTE_CONSTATE,
        actorId: adminId,
        payload: { notaireNom: input.notaireNom, reference: input.reference },
      });
      if (b.montantLibereVendeur > 0) {
        await this.ledger.postEntries(tx, {
          idempotencyKey: `location-vente-acte:${escrow.id}`,
          locationVenteEscrowId: escrow.id,
          entries: transfert(
            LedgerAccount.SEQUESTRE,
            LedgerAccount.VENDEUR,
            b.montantLibereVendeur,
            'crédit-achat libéré au vendeur',
          ),
        });
      }
      await this.applyTransition(
        tx,
        { id: escrow.id, state: LocationVenteEscrowState.ACTE_NOTARIE },
        LocationVenteEscrowState.CLOTUREE,
        { evenement: LocationVenteEvenement.CLOTURE, actorId: adminId },
      );
      await tx.locationVenteTransaction.update({
        where: { id: escrow.id },
        data: {
          acteNotarieAt: new Date(),
          clotureeAt: new Date(),
          notaireNom: input.notaireNom,
          notaireContact: input.notaireContact ?? null,
          acteReference: input.reference ?? null,
        },
      });
      if (b.montantLibereVendeur > 0) {
        await tx.payment.create({
          data: donneesVersement({
            id: payoutId,
            purpose: 'LIBERATION_VENDEUR',
            provider: this.provider.name,
            idempotencyKey: `location-vente-acte-payout:${escrow.id}`,
            amount: b.montantLibereVendeur,
            currency: escrow.currency,
            providerRef: init.providerRef,
            beneficiaire,
            cible: { locationVenteEscrowId: escrow.id },
          }),
        });
      }
    });

    await this.audit.record({
      actorId: adminId,
      action: 'LOCATION_VENTE_ACTE_NOTARIE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { notaire: input.notaireNom, montantLibereVendeur: b.montantLibereVendeur },
    });
    await this.notifications.push(escrow.bailleurId, 'LOCATION_VENTE_ACTE_NOTARIE', {
      locationVenteEscrowId: escrow.id,
    });
    await this.notifications.push(escrow.acheteurLocataireId, 'LOCATION_VENTE_ACTE_NOTARIE', {
      locationVenteEscrowId: escrow.id,
    });
    if (!beneficiaire && b.montantLibereVendeur > 0) {
      await this.signalerVersementSansCompteMM({
        paymentId: payoutId,
        purpose: 'LIBERATION_VENDEUR',
        montant: b.montantLibereVendeur,
        contexte: `acte notarié location-vente ${escrow.id}`,
      });
    }
    return this.adminView(escrow.id);
  }

  /**
   * Constat (acheteur-locataire ou admin) que le délai d'option est dépassé
   * sans levée — action explicite, aucun cron. Le crédit-achat accumulé est
   * acquis au bailleur (non remboursé), règle disclosée dès le dépôt d'annonce.
   */
  async constaterOptionExpiree(
    userId: string,
    role: UserRole,
    input: ConstaterOptionExpireeInput,
    ctx: Ctx,
  ): Promise<LocationVenteEscrowView> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    const partie = userId === escrow.acheteurLocataireId || userId === escrow.bailleurId || role === UserRole.ADMIN;
    if (!partie) throw new ForbiddenException('Vous n’êtes pas partie à ce séquestre');
    if (escrow.state !== LocationVenteEscrowState.BAIL_ACTIF) {
      throw new ConflictException(`Constat impossible depuis l’état ${escrow.state}`);
    }
    if (escrow.dateLimiteOption && escrow.dateLimiteOption.getTime() > Date.now()) {
      throw new ConflictException('Le délai de l’option d’achat n’est pas encore dépassé');
    }

    const montant = escrow.montantCreditAchatAccumule;
    const beneficiaire = montant > 0 ? await this.beneficiairePayout(escrow.bailleurId) : null;
    const payoutId = randomUUID();
    const init =
      beneficiaire && montant > 0
        ? await this.provider.initiate({
            amount: montant,
            currency: escrow.currency,
            operator: beneficiaire.operator,
            phone: beneficiaire.phone,
            reference: payoutId,
            purpose: 'LIBERATION_BAILLEUR',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== LocationVenteEscrowState.BAIL_ACTIF) {
        throw new ConflictException('Séquestre déjà avancé');
      }
      await this.applyTransition(tx, locked, LocationVenteEscrowState.OPTION_EXPIREE, {
        evenement: LocationVenteEvenement.OPTION_EXPIREE,
        actorId: userId,
      });
      if (montant > 0) {
        await this.ledger.postEntries(tx, {
          idempotencyKey: `location-vente-expire:${escrow.id}`,
          locationVenteEscrowId: escrow.id,
          entries: transfert(
            LedgerAccount.SEQUESTRE,
            LedgerAccount.BAILLEUR,
            montant,
            'crédit-achat non réclamé — option non levée',
          ),
        });
      }
      await this.applyTransition(
        tx,
        { id: escrow.id, state: LocationVenteEscrowState.OPTION_EXPIREE },
        LocationVenteEscrowState.CLOTUREE,
        { evenement: LocationVenteEvenement.CLOTURE, actorId: userId },
      );
      await tx.locationVenteTransaction.update({
        where: { id: escrow.id },
        data: { optionExpireeAt: new Date(), clotureeAt: new Date() },
      });
      if (montant > 0) {
        await tx.payment.create({
          data: donneesVersement({
            id: payoutId,
            purpose: 'LIBERATION_BAILLEUR',
            provider: this.provider.name,
            idempotencyKey: `location-vente-expire-payout:${escrow.id}`,
            amount: montant,
            currency: escrow.currency,
            providerRef: init.providerRef,
            beneficiaire,
            cible: { locationVenteEscrowId: escrow.id },
          }),
        });
      }
      await tx.listing.update({
        where: { id: escrow.listingId },
        data: { status: ListingStatus.PUBLIEE },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_OPTION_EXPIREE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { montantForfaitBailleur: montant },
    });
    const autre = userId === escrow.acheteurLocataireId ? escrow.bailleurId : escrow.acheteurLocataireId;
    await this.notifications.push(autre, 'LOCATION_VENTE_OPTION_EXPIREE', { locationVenteEscrowId: escrow.id });
    if (!beneficiaire && montant > 0) {
      await this.signalerVersementSansCompteMM({
        paymentId: payoutId,
        purpose: 'LIBERATION_BAILLEUR',
        montant,
        contexte: `option expirée location-vente ${escrow.id}`,
      });
    }
    return this.view(userId, escrow.id);
  }

  // ── Annulation ────────────────────────────────────────────────────────────

  async annuler(
    userId: string,
    role: UserRole,
    input: AnnulerLocationVenteInput,
    ctx: Ctx,
  ): Promise<LocationVenteEscrowView> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    const partie = userId === escrow.acheteurLocataireId || userId === escrow.bailleurId || role === UserRole.ADMIN;
    if (!partie) throw new ForbiddenException('Vous n’êtes pas partie à ce séquestre');
    const annulables: LocationVenteEscrowState[] = [
      LocationVenteEscrowState.FONDS_SECURISES,
      LocationVenteEscrowState.BAIL_ACTIF,
    ];
    if (!annulables.includes(escrow.state as LocationVenteEscrowState)) {
      throw new ConflictException(`Annulation impossible depuis l’état ${escrow.state}`);
    }

    // Avant l'entrée : tout est encore détenu, remboursement intégral.
    // Après l'entrée : seule la caution encore détenue est remboursable — le
    // crédit-achat déjà accumulé est acquis au bailleur, même règle qu'une
    // option non levée (disclosée dès le dépôt d'annonce).
    const enBail = escrow.state === LocationVenteEscrowState.BAIL_ACTIF;
    const montantRembourse = enBail ? escrow.caution : escrow.avance + escrow.caution + escrow.fraisService;
    const montantForfait = enBail ? escrow.montantCreditAchatAccumule : 0;

    const deposit =
      montantRembourse > 0
        ? await this.prisma.payment.findFirst({
            where: { locationVenteEscrowId: escrow.id, purpose: 'DEPOT_SEQUESTRE', status: 'CONFIRME' },
            orderBy: { settledAt: 'desc' },
          })
        : null;
    const refundId = randomUUID();
    const initRefund =
      deposit?.operator && deposit.payerPhone && montantRembourse > 0
        ? await this.provider.initiate({
            amount: montantRembourse,
            currency: escrow.currency,
            operator: deposit.operator,
            phone: deposit.payerPhone,
            reference: refundId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };
    const beneficiaireForfait = montantForfait > 0 ? await this.beneficiairePayout(escrow.bailleurId) : null;
    const forfaitId = randomUUID();
    const initForfait =
      beneficiaireForfait && montantForfait > 0
        ? await this.provider.initiate({
            amount: montantForfait,
            currency: escrow.currency,
            operator: beneficiaireForfait.operator,
            phone: beneficiaireForfait.phone,
            reference: forfaitId,
            purpose: 'LIBERATION_BAILLEUR',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      await this.applyTransition(tx, locked, LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE, {
        evenement: LocationVenteEvenement.ANNULATION,
        actorId: userId,
        payload: { motif: input.motif },
      });
      await tx.locationVenteTransaction.update({
        where: { id: escrow.id },
        data: { annulationMotif: input.motif },
      });
      const entries = [
        ...(montantRembourse > 0
          ? transfert(LedgerAccount.SEQUESTRE, LedgerAccount.LOCATAIRE, montantRembourse, 'annulation — remboursement')
          : []),
        ...(montantForfait > 0
          ? transfert(LedgerAccount.SEQUESTRE, LedgerAccount.BAILLEUR, montantForfait, 'annulation — crédit-achat acquis')
          : []),
      ];
      if (entries.length > 0) {
        await this.ledger.postEntries(tx, {
          idempotencyKey: `location-vente-annulation:${escrow.id}`,
          locationVenteEscrowId: escrow.id,
          entries,
          metadata: { motif: input.motif },
        });
      }
      if (montantRembourse > 0) {
        await tx.payment.create({
          data: {
            id: refundId,
            locationVenteEscrowId: escrow.id,
            purpose: 'REMBOURSEMENT',
            provider: this.provider.name,
            providerRef: initRefund.providerRef,
            idempotencyKey: `location-vente-annulation-refund:${escrow.id}`,
            operator: deposit?.operator ?? null,
            payerPhone: deposit?.payerPhone ?? null,
            amount: montantRembourse,
            currency: escrow.currency,
            status: 'EN_ATTENTE',
          },
        });
      }
      if (montantForfait > 0) {
        await tx.payment.create({
          data: donneesVersement({
            id: forfaitId,
            purpose: 'LIBERATION_BAILLEUR',
            provider: this.provider.name,
            idempotencyKey: `location-vente-annulation-forfait:${escrow.id}`,
            amount: montantForfait,
            currency: escrow.currency,
            providerRef: initForfait.providerRef,
            beneficiaire: beneficiaireForfait,
            cible: { locationVenteEscrowId: escrow.id },
          }),
        });
      }
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_ANNULEE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif: input.motif, montantRembourse, montantForfait },
    });
    const autre = userId === escrow.acheteurLocataireId ? escrow.bailleurId : escrow.acheteurLocataireId;
    await this.notifications.push(autre, 'LOCATION_VENTE_ANNULEE', { locationVenteEscrowId: escrow.id });
    if (!beneficiaireForfait && montantForfait > 0) {
      await this.signalerVersementSansCompteMM({
        paymentId: forfaitId,
        purpose: 'LIBERATION_BAILLEUR',
        montant: montantForfait,
        contexte: `annulation location-vente ${escrow.id}`,
      });
    }
    return this.view(userId, escrow.id, role === UserRole.ADMIN);
  }

  // ── Litige ────────────────────────────────────────────────────────────────

  async ouvrirLitige(userId: string, input: OpenLitigeLocationVenteInput, ctx: Ctx): Promise<LocationVenteEscrowView> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    const partie = userId === escrow.acheteurLocataireId || userId === escrow.bailleurId;
    if (!partie) throw new ForbiddenException('Vous n’êtes pas partie à ce séquestre');
    const ouvrables: LocationVenteEscrowState[] = [
      LocationVenteEscrowState.FONDS_SECURISES,
      LocationVenteEscrowState.BAIL_ACTIF,
      LocationVenteEscrowState.OPTION_LEVEE,
    ];
    if (!ouvrables.includes(escrow.state as LocationVenteEscrowState)) {
      throw new ConflictException(`Aucun litige possible depuis l’état ${escrow.state}`);
    }
    const dejaLitige = await this.prisma.dispute.findUnique({
      where: { locationVenteEscrowId: escrow.id },
    });
    if (dejaLitige) throw new ConflictException('Un litige est déjà ouvert');

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      await this.applyTransition(tx, locked, LocationVenteEscrowState.LITIGE, {
        evenement: LocationVenteEvenement.LITIGE_OUVERT,
        actorId: userId,
        payload: { motif: input.motif, preuves: input.preuves },
      });
      await tx.dispute.create({
        data: {
          locationVenteEscrowId: escrow.id,
          openedById: userId,
          motif: input.motif.slice(0, 120),
          description: input.motif,
        },
      });
      await tx.listing.update({
        where: { id: escrow.listingId },
        data: { status: ListingStatus.EN_LITIGE },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'LOCATION_VENTE_LITIGE_OUVERT',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    const autre = userId === escrow.acheteurLocataireId ? escrow.bailleurId : escrow.acheteurLocataireId;
    await this.notifications.push(autre, 'LOCATION_VENTE_LITIGE_OUVERT', { locationVenteEscrowId: escrow.id });
    return this.view(userId, escrow.id);
  }

  /**
   * Arbitrage admin : `LIBERER_PROPRIETAIRE` referme le litige sans mouvement de
   * fonds (le bail reprend) ; `REMBOURSER_LOCATAIRE` rembourse à
   * l'acheteur-locataire tout ce qui reste détenu en séquestre (caution +
   * crédit-achat accumulé).
   */
  async arbitrer(adminId: string, input: ArbitrageLocationVenteInput, ctx: Ctx): Promise<LocationVenteEscrowView> {
    const escrow = await this.prisma.locationVenteTransaction.findUnique({
      where: { id: input.locationVenteEscrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.state !== LocationVenteEscrowState.LITIGE) {
      throw new ConflictException('Ce séquestre n’est pas en litige');
    }

    const soldes = await this.ledger.soldesLocationVenteEscrow(escrow.id);
    const reste = Math.max(0, soldes[LedgerAccount.SEQUESTRE] ?? 0);
    const rembourseLocataire = input.issue === 'REMBOURSER_LOCATAIRE';
    const montant = rembourseLocataire ? reste : 0;

    const deposit =
      montant > 0
        ? await this.prisma.payment.findFirst({
            where: { locationVenteEscrowId: escrow.id, purpose: 'DEPOT_SEQUESTRE', status: 'CONFIRME' },
            orderBy: { settledAt: 'desc' },
          })
        : null;
    const payoutId = randomUUID();
    const init =
      deposit?.operator && deposit.payerPhone && montant > 0
        ? await this.provider.initiate({
            amount: montant,
            currency: escrow.currency,
            operator: deposit.operator,
            phone: deposit.payerPhone,
            reference: payoutId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== LocationVenteEscrowState.LITIGE) throw new ConflictException('Litige déjà tranché');

      if (montant > 0) {
        await this.ledger.postEntries(tx, {
          idempotencyKey: `location-vente-arbitrage:${escrow.id}`,
          locationVenteEscrowId: escrow.id,
          entries: transfert(LedgerAccount.SEQUESTRE, LedgerAccount.LOCATAIRE, montant, 'arbitrage — remboursement'),
          metadata: { issue: input.issue, montant },
        });
      }

      await this.applyTransition(
        tx,
        locked,
        rembourseLocataire ? LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE : LocationVenteEscrowState.BAIL_ACTIF,
        {
          evenement: rembourseLocataire
            ? LocationVenteEvenement.ARBITRAGE_LOCATAIRE
            : LocationVenteEvenement.ARBITRAGE_BAILLEUR,
          actorId: adminId,
          payload: { issue: input.issue, montant },
        },
      );
      await tx.dispute.update({
        where: { locationVenteEscrowId: escrow.id },
        data: {
          status: 'CLOS',
          decision: input.issue,
          partProprietaire: rembourseLocataire ? 0 : reste,
          motivation: input.motivation,
          resolvedAt: new Date(),
        },
      });
      await tx.listing.update({
        where: { id: escrow.listingId },
        data: { status: rembourseLocataire ? ListingStatus.PUBLIEE : ListingStatus.LOUEE },
      });
      if (montant > 0) {
        await tx.payment.create({
          data: {
            id: payoutId,
            locationVenteEscrowId: escrow.id,
            purpose: 'REMBOURSEMENT',
            provider: this.provider.name,
            providerRef: init.providerRef,
            idempotencyKey: `location-vente-arb-payout:${escrow.id}`,
            operator: deposit?.operator ?? null,
            payerPhone: deposit?.payerPhone ?? null,
            amount: montant,
            currency: escrow.currency,
            status: 'EN_ATTENTE',
          },
        });
      }
    });

    await this.audit.record({
      actorId: adminId,
      action: 'LOCATION_VENTE_ARBITRE',
      entityType: 'LocationVenteTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { issue: input.issue, montant },
    });
    await this.notifications.push(escrow.acheteurLocataireId, 'LOCATION_VENTE_ARBITRE', {
      locationVenteEscrowId: escrow.id,
    });
    await this.notifications.push(escrow.bailleurId, 'LOCATION_VENTE_ARBITRE', {
      locationVenteEscrowId: escrow.id,
    });

    const fait = `arbitrage-lv:${escrow.id}`;
    if (rembourseLocataire) {
      await this.score.record(escrow.acheteurLocataireId, ScoreEventReason.LITIGE_GAGNE, fait);
      await this.score.record(escrow.bailleurId, ScoreEventReason.LITIGE_PERDU, fait);
    } else {
      await this.score.record(escrow.bailleurId, ScoreEventReason.LITIGE_GAGNE, fait);
      await this.score.record(escrow.acheteurLocataireId, ScoreEventReason.LITIGE_PERDU, fait);
    }
    return this.adminView(escrow.id);
  }

  // ── Lecture ───────────────────────────────────────────────────────────────

  async listMine(userId: string): Promise<LocationVenteEscrowView[]> {
    const rows = await this.prisma.locationVenteTransaction.findMany({
      where: { OR: [{ acheteurLocataireId: userId }, { bailleurId: userId }] },
      orderBy: { createdAt: 'desc' },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    return rows.map((r) => this.toView(userId, r));
  }

  async adminList(state?: LocationVenteEscrowState): Promise<LocationVenteEscrowView[]> {
    const rows = await this.prisma.locationVenteTransaction.findMany({
      where: state ? { state } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    return rows.map((r) => this.toView(r.bailleurId, r));
  }

  async view(userId: string, id: string, adminBypass = false): Promise<LocationVenteEscrowView> {
    const r = await this.prisma.locationVenteTransaction.findUnique({
      where: { id },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!r) throw new NotFoundException('Séquestre introuvable');
    if (!adminBypass && r.acheteurLocataireId !== userId && r.bailleurId !== userId) {
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    }
    return this.toView(userId, r);
  }

  async adminView(id: string): Promise<LocationVenteEscrowView> {
    const r = await this.prisma.locationVenteTransaction.findUnique({
      where: { id },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!r) throw new NotFoundException('Séquestre introuvable');
    return this.toView(r.bailleurId, r);
  }

  // ── Internes ──────────────────────────────────────────────────────────────

  private echeanceBreakdown(escrow: {
    loyerMensuel: number;
    partAchatPourcentage: number;
  }): ReturnType<typeof calculerEcheanceLocationVente> {
    return calculerEcheanceLocationVente({
      loyerMensuel: escrow.loyerMensuel,
      partAchatPourcentage: escrow.partAchatPourcentage,
      tauxCommission: this.config.get('LOCATION_VENTE_COMMISSION_RATE'),
    });
  }

  private async beneficiairePayout(
    userId: string,
  ): Promise<{ operator: MobileMoneyOperator; phone: string } | null> {
    const mm = await this.prisma.mobileMoneyAccount.findFirst({
      where: { userId },
      orderBy: [{ verifiedAt: 'desc' }, { createdAt: 'desc' }],
    });
    if (!mm) return null;
    return { operator: mm.operator, phone: mm.phone };
  }

  private async notifyAdmins(template: string, payload: Prisma.InputJsonValue): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    await Promise.all(admins.map((a) => this.notifications.push(a.id, template, payload)));
  }

  private async lockRow(tx: Prisma.TransactionClient, id: string): Promise<LocationVenteTransaction> {
    await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM "public"."LocationVenteTransaction" WHERE id = ${id}::uuid FOR UPDATE`,
    );
    const row = await tx.locationVenteTransaction.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Séquestre introuvable');
    return row;
  }

  private async lockAndTransition(
    tx: Prisma.TransactionClient,
    id: string,
    to: LocationVenteEscrowState,
    evt: { evenement: string; actorId?: string; payload?: Prisma.InputJsonValue },
  ): Promise<void> {
    const row = await this.lockRow(tx, id);
    await this.applyTransition(tx, row, to, evt);
  }

  private async applyTransition(
    tx: Prisma.TransactionClient,
    escrow: { id: string; state: LocationVenteEscrowState },
    to: LocationVenteEscrowState,
    evt: { evenement: string; actorId?: string; payload?: Prisma.InputJsonValue },
  ): Promise<void> {
    try {
      appliquerTransitionLocationVente(escrow.state, to);
    } catch (e) {
      if (e instanceof TransitionLocationVenteInvalide) {
        throw new ConflictException(`Transition de séquestre impossible : ${escrow.state} → ${to}`);
      }
      throw e;
    }
    await tx.locationVenteTransaction.update({ where: { id: escrow.id }, data: { state: to } });
    await tx.locationVenteEvent.create({
      data: {
        transactionId: escrow.id,
        fromState: escrow.state,
        toState: to,
        evenement: evt.evenement,
        actorId: evt.actorId ?? null,
        payload: evt.payload,
      },
    });
  }

  private toView(
    userId: string,
    r: Prisma.LocationVenteTransactionGetPayload<{ include: { payments: true; events: true } }>,
  ): LocationVenteEscrowView {
    return {
      id: r.id,
      listingId: r.listingId,
      role: r.acheteurLocataireId === userId ? 'ACHETEUR_LOCATAIRE' : 'BAILLEUR',
      state: r.state as LocationVenteEscrowState,
      loyerMensuel: r.loyerMensuel,
      avance: r.avance,
      caution: r.caution,
      fraisService: r.fraisService,
      prixConvenu: r.prixConvenu,
      partAchatPourcentage: r.partAchatPourcentage,
      dureeOptionMois: r.dureeOptionMois,
      montantCreditAchatAccumule: r.montantCreditAchatAccumule,
      nombreEcheancesPayees: r.nombreEcheancesPayees,
      totalADeposer: r.avance + r.caution + r.fraisService,
      dateLimiteOption: r.dateLimiteOption?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      paiements: [...r.payments]
        .sort((a, c) => a.initiatedAt.getTime() - c.initiatedAt.getTime())
        .map((p) => ({
          id: p.id,
          purpose: p.purpose,
          amount: p.amount,
          status: p.status,
          initiatedAt: p.initiatedAt.toISOString(),
        })),
      evenements: r.events.map((e) => ({
        de: e.fromState,
        vers: e.toState,
        evenement: e.evenement,
        le: e.createdAt.toISOString(),
      })),
    };
  }
}
