import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import type { EscrowTransaction } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  EscrowEvenement,
  EscrowState,
  LedgerAccount,
  ListingStatus,
  ReceiptType,
  ScoreEventReason,
  TransitionEscrowInvalide,
  TransactionType,
  appliquerTransition,
  calculerEscrow,
  transfert,
  type ArbitrageInput,
  type ConfirmEntreeInput,
  type EscrowDetail,
  type FundEscrowInput,
  type MobileMoneyOperator,
  type OpenLitigeInput,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { HashingService } from '../common/crypto/hashing.service.js';
import { AppConfigService } from '../config/config.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ReceiptService } from '../billing/receipt.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScoreService } from '../reputation/score.service.js';
import { LedgerService } from './ledger.service.js';
import { donneesVersement, MOTIF_VERSEMENT_SANS_COMPTE_MM } from './payout-record.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './providers/payment-provider.js';

type Ctx = { ip: string | null; userAgent: string | null };

/** Contrat partagé avec le web/mobile (voir `@monbail/domain`). */
export type EscrowView = EscrowDetail;

/** Purposes correspondant à un versement sortant Mobile Money (libération / remboursement). */
export const PAYOUT_PURPOSES = [
  'LIBERATION_BAILLEUR',
  'LIBERATION_VENDEUR',
  'LIBERATION_HOTE',
  'REMBOURSEMENT',
] as const;

/** Ligne de la file de supervision des versements sortants (`/admin/escrow/versements`). */
export interface PayoutSupervisionLine {
  id: string;
  purpose: string;
  provider: string;
  status: string;
  amount: number;
  currency: string;
  operator: string | null;
  payerPhone: string | null;
  failureReason: string | null;
  initiatedAt: string;
  escrowId: string | null;
  saleEscrowId: string | null;
  reservationEscrowId: string | null;
  locationVenteEscrowId: string | null;
  /** Nombre d'envois CinetPay déjà tentés pour ce versement. */
  tentatives: number;
}

function readPayoutTentatives(raw: unknown): number {
  return Number((raw as { transfert?: { tentatives?: number } } | null)?.transfert?.tentatives ?? 0);
}

/**
 * Séquestre de **location**. Règles de sécurité :
 *   - tout montant est recalculé serveur depuis l'annonce + la config (jamais lu
 *     dans le corps de la requête) ;
 *   - toute transition d'état s'exécute dans une transaction avec verrou de la
 *     ligne séquestre (`SELECT ... FOR UPDATE`) — pas de double-libération ;
 *   - toute transition est journalisée (`EscrowEvent`) et écrite au grand livre.
 */
@Injectable()
export class EscrowService {
  private readonly logger = new Logger(EscrowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly hashing: HashingService,
    private readonly notifications: NotificationsService,
    private readonly score: ScoreService,
    private readonly receipts: ReceiptService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  // ── Ouverture ─────────────────────────────────────────────────────────────

  async open(userId: string, listingId: string, ctx: Ctx): Promise<EscrowView> {
    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.transactionType !== TransactionType.LOCATION) {
      throw new BadRequestException('Cette annonce n’est pas une location');
    }
    if (listing.status !== ListingStatus.PUBLIEE) {
      throw new ConflictException('Cette annonce n’est pas disponible à la réservation');
    }
    if (listing.ownerId === userId) {
      throw new ForbiddenException('Vous ne pouvez pas réserver votre propre annonce');
    }
    if (
      listing.loyerMensuel == null ||
      listing.avanceDemandee == null ||
      listing.cautionDemandee == null
    ) {
      throw new BadRequestException('L’annonce ne précise pas les montants de location');
    }

    const dejaEnCours = await this.prisma.escrowTransaction.findFirst({
      where: {
        listingId,
        locataireId: userId,
        state: { notIn: [EscrowState.CLOTUREE, EscrowState.REMBOURSEMENT_LOCATAIRE] },
      },
      select: { id: true },
    });
    if (dejaEnCours) {
      throw new ConflictException('Un séquestre est déjà en cours pour cette annonce');
    }

    const b = calculerEscrow({
      loyerMensuel: listing.loyerMensuel,
      avanceDemandee: listing.avanceDemandee,
      cautionDemandee: listing.cautionDemandee,
      tauxCommission: this.config.get('ESCROW_COMMISSION_RATE'),
      fraisServiceFixe: this.config.get('ESCROW_SERVICE_FEE'),
      tauxFondsGarantie: this.config.get('GUARANTEE_FUND_RATE'),
    });

    const escrow = await this.prisma.escrowTransaction.create({
      data: {
        listingId,
        locataireId: userId,
        proprietaireId: listing.ownerId,
        state: EscrowState.INITIEE,
        loyerMensuel: listing.loyerMensuel,
        avance: b.montantAvance,
        caution: b.montantCaution,
        fraisService: b.fraisService,
        commission: b.commission,
        netProprietaire: b.netBailleurAvance,
        currency: this.config.get('PAYMENT_CURRENCY'),
        events: {
          create: {
            fromState: EscrowState.INITIEE,
            toState: EscrowState.INITIEE,
            evenement: EscrowEvenement.DEPOT_INITIE,
            actorId: userId,
          },
        },
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'ESCROW_OUVERT',
      entityType: 'EscrowTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { listingId, totalADeposer: b.totalADeposer },
    });
    await this.notifications.push(listing.ownerId, 'ESCROW_OUVERT', { escrowId: escrow.id });

    return this.view(userId, escrow.id);
  }

  // ── Dépôt des fonds (encaissement Mobile Money) ───────────────────────────

  async fund(
    userId: string,
    input: FundEscrowInput,
    ctx: Ctx,
  ): Promise<{
    paymentId: string;
    providerRef: string;
    state: EscrowState;
    /** URL de page de paiement hébergée (PSP à redirection) — absente avec le simulateur. */
    redirectUrl?: string;
  }> {
    const escrow = await this.prisma.escrowTransaction.findUnique({
      where: { id: input.escrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.locataireId !== userId)
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    if (escrow.state !== EscrowState.INITIEE) {
      throw new ConflictException(`Le dépôt n’est pas possible depuis l’état ${escrow.state}`);
    }

    const breakdown = this.recompute(escrow);
    const idempotencyKey = `escrow-fund:${escrow.id}`;

    // Un Payment unique par intention de dépôt (contrainte unique sur idempotencyKey).
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey } });
    if (existing && existing.status === 'EN_ATTENTE') {
      return {
        paymentId: existing.id,
        providerRef: existing.providerRef ?? '',
        state: escrow.state,
      };
    }

    const paymentId = randomUUID();
    const init = await this.provider.initiate({
      amount: breakdown.totalADeposer,
      currency: escrow.currency,
      operator: input.operator,
      phone: input.payerPhone,
      reference: paymentId,
      purpose: 'DEPOT_SEQUESTRE',
    });

    await this.prisma.$transaction(async (tx) => {
      await this.lockAndTransition(tx, escrow.id, EscrowState.PAIEMENT_EN_ATTENTE, {
        evenement: EscrowEvenement.DEPOT_INITIE,
        actorId: userId,
      });
      await tx.payment.create({
        data: {
          id: paymentId,
          escrowId: escrow.id,
          purpose: 'DEPOT_SEQUESTRE',
          provider: this.provider.name,
          providerRef: init.providerRef,
          idempotencyKey,
          operator: input.operator,
          payerPhone: input.payerPhone,
          amount: breakdown.totalADeposer,
          currency: escrow.currency,
          status: 'EN_ATTENTE',
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'ESCROW_DEPOT_INITIE',
      entityType: 'EscrowTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { paymentId, montant: breakdown.totalADeposer, operateur: input.operator },
    });

    return {
      paymentId,
      providerRef: init.providerRef,
      state: EscrowState.PAIEMENT_EN_ATTENTE,
      redirectUrl: init.redirectUrl,
    };
  }

  // ── Confirmations issues des webhooks (appelées par PaymentWebhookService) ──

  /** Encaissement confirmé : sécurise les fonds. Contrôle d'intégrité du montant. */
  async onDepositConfirmed(paymentId: string, reportedAmount: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || !payment.escrowId) return;
      if (payment.status === 'CONFIRME') return; // déjà traité

      const escrow = await this.lockRow(tx, payment.escrowId);
      if (escrow.state !== EscrowState.PAIEMENT_EN_ATTENTE) return;

      if (reportedAmount !== payment.amount) {
        // Le PSP annonce un montant différent de celui recalculé : on ne sécurise
        // pas, on marque pour revue humaine.
        await tx.payment.update({
          where: { id: paymentId },
          data: { failureReason: `montant incohérent : ${reportedAmount} ≠ ${payment.amount}` },
        });
        this.logger.error(
          `Séquestre ${escrow.id} : montant webhook ${reportedAmount} ≠ attendu ${payment.amount} — mise en revue`,
        );
        await this.audit.record({
          action: 'ESCROW_MONTANT_INCOHERENT',
          entityType: 'EscrowTransaction',
          entityId: escrow.id,
          metadata: { paymentId, reportedAmount, expected: payment.amount },
        });
        return;
      }

      const b = this.recompute(escrow);
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'CONFIRME', settledAt: new Date() },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `escrow-secure:${escrow.id}`,
        escrowId: escrow.id,
        entries: transfert(
          LedgerAccount.PSP,
          LedgerAccount.SEQUESTRE,
          b.totalADeposer,
          'dépôt séquestre location',
        ),
        metadata: { paymentId },
      });

      const retractationDeadline = new Date(
        Date.now() + this.config.get('ESCROW_RETRACTATION_HOURS') * 3_600_000,
      );
      await this.applyTransition(tx, escrow, EscrowState.FONDS_SECURISES, {
        evenement: EscrowEvenement.PAIEMENT_CONFIRME,
      });
      await tx.escrowTransaction.update({
        where: { id: escrow.id },
        data: { fondsSecurisesAt: new Date(), retractationDeadline },
      });
      await tx.listing.update({
        where: { id: escrow.listingId },
        data: { status: ListingStatus.RESERVEE },
      });
    });

    const e = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { escrow: true },
    });
    if (e?.escrow) {
      await this.notifications.push(e.escrow.locataireId, 'ESCROW_FONDS_SECURISES', {
        escrowId: e.escrow.id,
      });
      await this.notifications.push(e.escrow.proprietaireId, 'ESCROW_FONDS_SECURISES', {
        escrowId: e.escrow.id,
      });
    }
  }

  /** Encaissement échoué : le séquestre revient à INITIEE pour un nouvel essai. */
  async onDepositFailed(paymentId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || !payment.escrowId || payment.status !== 'EN_ATTENTE') return;
      const escrow = await this.lockRow(tx, payment.escrowId);
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'ECHOUE', failureReason: reason },
      });
      if (escrow.state === EscrowState.PAIEMENT_EN_ATTENTE) {
        await this.applyTransition(tx, escrow, EscrowState.INITIEE, {
          evenement: EscrowEvenement.PAIEMENT_ECHOUE,
        });
      }
    });
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { escrow: true },
    });
    if (p?.escrow) {
      await this.notifications.push(p.escrow.locataireId, 'ESCROW_PAIEMENT_ECHOUE', {
        escrowId: p.escrow.id,
        raison: reason,
      });
    }
  }

  /** Versement sortant (libération / remboursement) confirmé par le PSP. */
  async onPayoutConfirmed(paymentId: string, kind: 'payout' | 'refund'): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { escrow: true },
    });
    if (!payment || payment.status !== 'EN_ATTENTE') return;

    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: kind === 'refund' ? 'REMBOURSE' : 'CONFIRME', settledAt: new Date() },
    });

    if (kind === 'refund' && payment.escrow) {
      await this.prisma.$transaction(async (tx) => {
        const escrow = await this.lockRow(tx, payment.escrow!.id);
        if (escrow.state !== EscrowState.REMBOURSEMENT_LOCATAIRE) return;
        await this.applyTransition(tx, escrow, EscrowState.CLOTUREE, {
          evenement: EscrowEvenement.CLOTURE,
        });
        await tx.escrowTransaction.update({
          where: { id: escrow.id },
          data: { clotureeAt: new Date() },
        });
        await tx.listing.update({
          where: { id: escrow.listingId },
          data: { status: ListingStatus.PUBLIEE },
        });
      });
      await this.notifications.push(payment.escrow.locataireId, 'ESCROW_REMBOURSE', {
        escrowId: payment.escrow.id,
      });
    }
  }

  /**
   * Versement sortant **en échec** chez le PSP (float insuffisant, numéro
   * invalide, opérateur indisponible…). Les fonds restent dus : on ne touche ni
   * au grand livre ni à l'état du séquestre — c'est un incident d'exploitation.
   * Le versement passe en `ECHOUE` et rejoint la file de régularisation admin.
   */
  async onPayoutFailed(paymentId: string, reason: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.status !== 'EN_ATTENTE') return;
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'ECHOUE', failureReason: reason.slice(0, 500) },
    });
    await this.audit.record({
      action: 'ESCROW_VERSEMENT_ECHEC',
      entityType: 'Payment',
      entityId: paymentId,
      metadata: { purpose: payment.purpose, montant: payment.amount, escrowId: payment.escrowId, reason },
    });
    await this.notifyAdmins('ADMIN_VERSEMENT_ECHEC', {
      paymentId,
      purpose: payment.purpose,
      montant: payment.amount,
      motif: reason,
    });
    this.logger.error(
      `Versement ${paymentId} (${payment.purpose}) en échec : ${reason} — à régulariser`,
    );
  }

  /**
   * Un versement a été créé `ECHOUE` d'emblée faute de compte Mobile Money pour
   * le bénéficiaire (`donneesVersement`). Le `Payment` est déjà en base ; ici on
   * trace et on alerte l'équipe comme pour un échec PSP.
   */
  private async signalerVersementSansCompteMM(args: {
    paymentId: string;
    purpose: string;
    montant: number;
    contexte: string;
  }): Promise<void> {
    await this.audit.record({
      action: 'ESCROW_VERSEMENT_SANS_COMPTE_MM',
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
      `Versement ${args.paymentId} (${args.purpose}) sans coordonnées Mobile Money (${args.contexte}) — à régulariser`,
    );
  }

  // ── Confirmation d'entrée par le locataire ────────────────────────────────

  async confirmEntree(userId: string, input: ConfirmEntreeInput, ctx: Ctx): Promise<EscrowView> {
    const escrow = await this.prisma.escrowTransaction.findUnique({
      where: { id: input.escrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.locataireId !== userId)
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    if (escrow.state !== EscrowState.FONDS_SECURISES) {
      throw new ConflictException(`Confirmation impossible depuis l’état ${escrow.state}`);
    }

    const b = this.recompute(escrow);

    if (input.conforme) {
      const beneficiaire = await this.beneficiairePayout(escrow.proprietaireId);
      const payoutId = randomUUID();
      const init = beneficiaire
        ? await this.provider.initiate({
            amount: b.netBailleurAvance,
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
        if (locked.state !== EscrowState.FONDS_SECURISES) {
          throw new ConflictException('Séquestre déjà avancé');
        }
        await this.ledger.postEntries(tx, {
          idempotencyKey: `escrow-release:${escrow.id}`,
          escrowId: escrow.id,
          entries: [
            ...transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.BAILLEUR,
              b.netBailleurAvance,
              'avance nette bailleur',
            ),
            ...transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.COMMISSION_MONBAIL,
              b.commissionNette,
              'commission monbail',
            ),
            ...transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.FONDS_GARANTIE,
              b.fondsGarantie,
              'dotation fonds de garantie',
            ),
            ...transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.COMMISSION_MONBAIL,
              b.fraisService,
              'frais de service',
            ),
          ].filter((e) => e.amountXof > 0),
        });
        await this.applyTransition(tx, locked, EscrowState.AVANCE_LIBEREE, {
          evenement: EscrowEvenement.ENTREE_CONFIRMEE,
          actorId: userId,
          payload: { commentaire: input.commentaire },
        });
        await tx.escrowTransaction.update({
          where: { id: escrow.id },
          data: { avanceLibereeAt: new Date() },
        });
        await tx.deposit.upsert({
          where: { escrowId: escrow.id },
          create: { escrowId: escrow.id, montant: b.montantCaution, currency: escrow.currency },
          update: {},
        });
        await tx.guaranteeFundEntry.create({
          data: {
            escrowId: escrow.id,
            type: 'PRELEVEMENT_COMMISSION',
            montant: b.fondsGarantie,
            motif: `séquestre ${escrow.id}`,
          },
        });
        await tx.payment.create({
          data: donneesVersement({
            id: payoutId,
            purpose: 'LIBERATION_BAILLEUR',
            provider: this.provider.name,
            idempotencyKey: `escrow-payout:${escrow.id}`,
            amount: b.netBailleurAvance,
            currency: escrow.currency,
            providerRef: init.providerRef,
            beneficiaire,
            cible: { escrowId: escrow.id },
          }),
        });
      });

      await this.audit.record({
        actorId: userId,
        action: 'ESCROW_ENTREE_CONFORME',
        entityType: 'EscrowTransaction',
        entityId: escrow.id,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      await this.notifications.push(escrow.proprietaireId, 'ESCROW_AVANCE_LIBEREE', {
        escrowId: escrow.id,
      });
      // Reçu de la commission prélevée par monbail (à destination du bailleur).
      await this.receipts
        .emit({
          userId: escrow.proprietaireId,
          type: ReceiptType.COMMISSION_SEQUESTRE_LOCATION,
          montantTTC: b.commission + b.fraisService,
          escrowId: escrow.id,
          lignes: [
            { libelle: 'Commission de séquestre', montantHT: b.commission },
            { libelle: 'Frais de service', montantHT: b.fraisService },
          ],
        })
        .catch((e) => this.logger.warn(`Reçu commission non émis : ${(e as Error).message}`));
      if (!beneficiaire) {
        await this.signalerVersementSansCompteMM({
          paymentId: payoutId,
          purpose: 'LIBERATION_BAILLEUR',
          montant: b.netBailleurAvance,
          contexte: `séquestre ${escrow.id}`,
        });
      }
      return this.view(userId, escrow.id);
    }

    // Non conforme → remboursement intégral du locataire.
    const deposit = await this.prisma.payment.findFirst({
      where: { escrowId: escrow.id, purpose: 'DEPOT_SEQUESTRE', status: 'CONFIRME' },
      orderBy: { settledAt: 'desc' },
    });
    const refundId = randomUUID();
    const init =
      deposit?.operator && deposit.payerPhone
        ? await this.provider.initiate({
            amount: b.totalADeposer,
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
      if (locked.state !== EscrowState.FONDS_SECURISES) {
        throw new ConflictException('Séquestre déjà avancé');
      }
      await this.ledger.postEntries(tx, {
        idempotencyKey: `escrow-refund:${escrow.id}`,
        escrowId: escrow.id,
        entries: transfert(
          LedgerAccount.SEQUESTRE,
          LedgerAccount.LOCATAIRE,
          b.totalADeposer,
          'remboursement locataire (bien non conforme)',
        ),
        metadata: { commentaire: input.commentaire },
      });
      await this.applyTransition(tx, locked, EscrowState.REMBOURSEMENT_LOCATAIRE, {
        evenement: EscrowEvenement.BIEN_NON_CONFORME,
        actorId: userId,
        payload: { commentaire: input.commentaire },
      });
      await tx.payment.create({
        data: {
          id: refundId,
          escrowId: escrow.id,
          purpose: 'REMBOURSEMENT',
          provider: this.provider.name,
          providerRef: init.providerRef,
          idempotencyKey: `escrow-refund-payout:${escrow.id}`,
          operator: deposit?.operator ?? null,
          payerPhone: deposit?.payerPhone ?? null,
          amount: b.totalADeposer,
          currency: escrow.currency,
          status: 'EN_ATTENTE',
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'ESCROW_ENTREE_NON_CONFORME',
      entityType: 'EscrowTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    await this.notifications.push(escrow.proprietaireId, 'ESCROW_NON_CONFORME', {
      escrowId: escrow.id,
    });
    return this.view(userId, escrow.id);
  }

  // ── Litige ────────────────────────────────────────────────────────────────

  async ouvrirLitige(userId: string, input: OpenLitigeInput, ctx: Ctx): Promise<EscrowView> {
    const escrow = await this.prisma.escrowTransaction.findUnique({
      where: { id: input.escrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    const partie = userId === escrow.locataireId || userId === escrow.proprietaireId;
    if (!partie) throw new ForbiddenException('Vous n’êtes pas partie à ce séquestre');
    const ouvrables: EscrowState[] = [
      EscrowState.FONDS_SECURISES,
      EscrowState.AVANCE_LIBEREE,
      EscrowState.BAIL_ACTIF,
    ];
    if (!ouvrables.includes(escrow.state)) {
      throw new ConflictException(`Aucun litige possible depuis l’état ${escrow.state}`);
    }
    const dejaLitige = await this.prisma.dispute.findUnique({ where: { escrowId: escrow.id } });
    if (dejaLitige) throw new ConflictException('Un litige est déjà ouvert');

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      await this.applyTransition(tx, locked, EscrowState.LITIGE, {
        evenement: EscrowEvenement.LITIGE_OUVERT,
        actorId: userId,
        payload: { motif: input.motif, preuves: input.preuves },
      });
      await tx.dispute.create({
        data: {
          escrowId: escrow.id,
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
      action: 'ESCROW_LITIGE_OUVERT',
      entityType: 'EscrowTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    const autre = userId === escrow.locataireId ? escrow.proprietaireId : escrow.locataireId;
    await this.notifications.push(autre, 'ESCROW_LITIGE_OUVERT', { escrowId: escrow.id });
    return this.view(userId, escrow.id);
  }

  // ── Arbitrage admin d'un litige ──────────────────────────────────────────

  async arbitrer(adminId: string, input: ArbitrageInput, ctx: Ctx): Promise<EscrowView> {
    const escrow = await this.prisma.escrowTransaction.findUnique({
      where: { id: input.escrowId },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.state !== EscrowState.LITIGE) {
      throw new ConflictException('Ce séquestre n’est pas en litige');
    }

    const soldes = await this.ledger.soldesEscrow(escrow.id);
    const reste = Math.max(0, soldes[LedgerAccount.SEQUESTRE] ?? 0);
    const frac =
      input.issue === 'LIBERER_BAILLEUR'
        ? 1
        : input.issue === 'REMBOURSER_LOCATAIRE'
          ? 0
          : (input.partBailleur ?? 0);
    const montantBailleur = Math.round(reste * frac);
    const montantLocataire = reste - montantBailleur;

    const beneficiaire =
      montantBailleur > 0 ? await this.beneficiairePayout(escrow.proprietaireId) : null;
    const deposit =
      montantLocataire > 0
        ? await this.prisma.payment.findFirst({
            where: { escrowId: escrow.id, purpose: 'DEPOT_SEQUESTRE', status: 'CONFIRME' },
            orderBy: { settledAt: 'desc' },
          })
        : null;
    const payoutBailleurId = randomUUID();
    const payoutLocataireId = randomUUID();
    const initBailleur =
      beneficiaire && montantBailleur > 0
        ? await this.provider.initiate({
            amount: montantBailleur,
            currency: escrow.currency,
            operator: beneficiaire.operator,
            phone: beneficiaire.phone,
            reference: payoutBailleurId,
            purpose: 'LIBERATION_BAILLEUR',
            payout: true,
          })
        : { providerRef: '' };
    const initLocataire =
      deposit?.operator && deposit.payerPhone && montantLocataire > 0
        ? await this.provider.initiate({
            amount: montantLocataire,
            currency: escrow.currency,
            operator: deposit.operator,
            phone: deposit.payerPhone,
            reference: payoutLocataireId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== EscrowState.LITIGE) throw new ConflictException('Litige déjà tranché');

      if (reste > 0) {
        const entries = [
          ...(montantBailleur > 0
            ? transfert(
                LedgerAccount.SEQUESTRE,
                LedgerAccount.BAILLEUR,
                montantBailleur,
                'arbitrage — part bailleur',
              )
            : []),
          ...(montantLocataire > 0
            ? transfert(
                LedgerAccount.SEQUESTRE,
                LedgerAccount.LOCATAIRE,
                montantLocataire,
                'arbitrage — part locataire',
              )
            : []),
        ];
        await this.ledger.postEntries(tx, {
          idempotencyKey: `escrow-arbitrage:${escrow.id}`,
          escrowId: escrow.id,
          entries,
          metadata: { issue: input.issue, montantBailleur, montantLocataire },
        });
      }

      await this.applyTransition(tx, locked, EscrowState.CLOTUREE, {
        evenement:
          input.issue === 'REMBOURSER_LOCATAIRE'
            ? EscrowEvenement.ARBITRAGE_LOCATAIRE
            : EscrowEvenement.ARBITRAGE_BAILLEUR,
        actorId: adminId,
        payload: { issue: input.issue, montantBailleur, montantLocataire },
      });
      await tx.escrowTransaction.update({
        where: { id: escrow.id },
        data: { clotureeAt: new Date() },
      });
      await tx.dispute.update({
        where: { escrowId: escrow.id },
        data: {
          status: 'CLOS',
          decision:
            input.issue === 'LIBERER_BAILLEUR'
              ? 'LIBERER_PROPRIETAIRE'
              : input.issue === 'REMBOURSER_LOCATAIRE'
                ? 'REMBOURSER_LOCATAIRE'
                : 'PARTAGE',
          arbitreId: adminId,
          partProprietaire: montantBailleur,
          motivation: input.motivation,
          resolvedAt: new Date(),
        },
      });
      await tx.listing.update({
        where: { id: escrow.listingId },
        data: { status: ListingStatus.PUBLIEE },
      });
      if (montantBailleur > 0) {
        await tx.payment.create({
          data: donneesVersement({
            id: payoutBailleurId,
            purpose: 'LIBERATION_BAILLEUR',
            provider: this.provider.name,
            idempotencyKey: `escrow-arb-payout-bailleur:${escrow.id}`,
            amount: montantBailleur,
            currency: escrow.currency,
            providerRef: initBailleur.providerRef,
            beneficiaire,
            cible: { escrowId: escrow.id },
          }),
        });
      }
      if (deposit?.operator && deposit.payerPhone && montantLocataire > 0) {
        await tx.payment.create({
          data: {
            id: payoutLocataireId,
            escrowId: escrow.id,
            purpose: 'REMBOURSEMENT',
            provider: this.provider.name,
            providerRef: initLocataire.providerRef,
            idempotencyKey: `escrow-arb-payout-locataire:${escrow.id}`,
            operator: deposit.operator,
            payerPhone: deposit.payerPhone,
            amount: montantLocataire,
            currency: escrow.currency,
            status: 'EN_ATTENTE',
          },
        });
      }
    });

    await this.audit.record({
      actorId: adminId,
      action: 'ESCROW_ARBITRE',
      entityType: 'EscrowTransaction',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { issue: input.issue, montantBailleur, montantLocataire },
    });
    await this.notifications.push(escrow.locataireId, 'ESCROW_ARBITRE', { escrowId: escrow.id });
    await this.notifications.push(escrow.proprietaireId, 'ESCROW_ARBITRE', { escrowId: escrow.id });
    if (!beneficiaire && montantBailleur > 0) {
      await this.signalerVersementSansCompteMM({
        paymentId: payoutBailleurId,
        purpose: 'LIBERATION_BAILLEUR',
        montant: montantBailleur,
        contexte: `arbitrage du séquestre ${escrow.id}`,
      });
    }

    // Réputation : le perdant d'un arbitrage encaisse une pénalité, le gagnant un
    // léger bonus. Un partage ne bouge rien.
    const fait = `arbitrage:${escrow.id}`;
    if (input.issue === 'LIBERER_BAILLEUR') {
      await this.score.record(escrow.proprietaireId, ScoreEventReason.LITIGE_GAGNE, fait);
      await this.score.record(escrow.locataireId, ScoreEventReason.LITIGE_PERDU, fait);
    } else if (input.issue === 'REMBOURSER_LOCATAIRE') {
      await this.score.record(escrow.locataireId, ScoreEventReason.LITIGE_GAGNE, fait);
      await this.score.record(escrow.proprietaireId, ScoreEventReason.LITIGE_PERDU, fait);
    }
    return this.adminView(escrow.id);
  }

  async adminList(state?: EscrowState): Promise<EscrowView[]> {
    const rows = await this.prisma.escrowTransaction.findMany({
      where: state ? { state } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    return rows.map((r) => this.toView(r.proprietaireId, r));
  }

  async adminView(escrowId: string): Promise<EscrowView> {
    const r = await this.prisma.escrowTransaction.findUnique({
      where: { id: escrowId },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!r) throw new NotFoundException('Séquestre introuvable');
    return this.toView(r.proprietaireId, r);
  }

  async integrite(): Promise<{
    equilibre: boolean;
    anomalies: Array<{
      escrowId: string | null;
      saleEscrowId: string | null;
      reservationEscrowId: string | null;
      locationVenteEscrowId: string | null;
      ecart: number;
    }>;
  }> {
    const anomalies = await this.ledger.transactionsDesequilibrees();
    return { equilibre: anomalies.length === 0, anomalies };
  }

  // ── Versements sortants : supervision & régularisation (admin) ────────────

  /**
   * File des versements sortants (libérations + remboursements) encore en
   * attente ou en échec — tous flux confondus (location, vente, séjour). Sert au
   * pilotage des virements CinetPay Transfer bloqués.
   */
  async versementsEnAttente(): Promise<PayoutSupervisionLine[]> {
    const rows = await this.prisma.payment.findMany({
      where: {
        purpose: { in: [...PAYOUT_PURPOSES] },
        status: { in: ['EN_ATTENTE', 'ECHOUE'] },
      },
      orderBy: [{ status: 'asc' }, { initiatedAt: 'asc' }],
      take: 200,
    });
    return rows.map((p) => ({
      id: p.id,
      purpose: p.purpose,
      provider: p.provider,
      status: p.status,
      amount: p.amount,
      currency: p.currency,
      operator: p.operator,
      payerPhone: p.payerPhone,
      failureReason: p.failureReason,
      initiatedAt: p.initiatedAt.toISOString(),
      escrowId: p.escrowId,
      saleEscrowId: p.saleEscrowId,
      reservationEscrowId: p.reservationEscrowId,
      locationVenteEscrowId: p.locationVenteEscrowId,
      tentatives: readPayoutTentatives(p.rawWebhook),
    }));
  }

  /**
   * Régularise un versement en échec : après correction (float réappprovisionné,
   * numéro Mobile Money mis à jour), le repasse en `EN_ATTENTE` pour que le
   * balayage le retente. Un nouveau numéro / opérateur peut être fourni.
   */
  async relancerVersement(
    adminId: string,
    paymentId: string,
    override?: { operator?: MobileMoneyOperator; payerPhone?: string },
  ): Promise<PayoutSupervisionLine> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Versement introuvable');
    if (!(PAYOUT_PURPOSES as readonly string[]).includes(payment.purpose)) {
      throw new BadRequestException('Ce paiement n’est pas un versement sortant');
    }
    if (payment.status !== 'ECHOUE' && payment.status !== 'EN_ATTENTE') {
      throw new ConflictException(`Un versement ${payment.status} ne peut pas être relancé`);
    }
    const operator = override?.operator ?? payment.operator;
    const payerPhone = override?.payerPhone?.trim() || payment.payerPhone;
    if (!operator || !payerPhone) {
      throw new BadRequestException(
        'Ce versement n’a pas de coordonnées Mobile Money — fournissez l’opérateur et le numéro du bénéficiaire pour le régulariser.',
      );
    }
    const base = (payment.rawWebhook ?? {}) as Record<string, unknown>;
    const { transfert: _rejoue, ...resteSuivi } = base;
    void _rejoue;
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'EN_ATTENTE',
        failureReason: null,
        operator,
        payerPhone,
        // Un versement gelé faute de compte Mobile Money n'a jamais eu de
        // référence de rapprochement : on lui attribue son propre id, comme
        // l'aurait fait `provider.initiate`. Le balayage la retrouvera.
        providerRef: payment.providerRef ?? paymentId,
        // Remet le compteur de tentatives à zéro : la correction admin justifie
        // un nouveau cycle d'envoi complet.
        rawWebhook: resteSuivi as unknown as Prisma.InputJsonValue,
      },
    });
    await this.audit.record({
      actorId: adminId,
      action: 'ESCROW_VERSEMENT_RELANCE',
      entityType: 'Payment',
      entityId: paymentId,
      metadata: {
        purpose: payment.purpose,
        montant: payment.amount,
        numeroChange: Boolean(override?.payerPhone),
      },
    });
    const apres = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    return {
      id: apres.id,
      purpose: apres.purpose,
      provider: apres.provider,
      status: apres.status,
      amount: apres.amount,
      currency: apres.currency,
      operator: apres.operator,
      payerPhone: apres.payerPhone,
      failureReason: apres.failureReason,
      initiatedAt: apres.initiatedAt.toISOString(),
      escrowId: apres.escrowId,
      saleEscrowId: apres.saleEscrowId,
      reservationEscrowId: apres.reservationEscrowId,
      locationVenteEscrowId: apres.locationVenteEscrowId,
      tentatives: 0,
    };
  }

  // ── Lecture ───────────────────────────────────────────────────────────────

  async listMine(userId: string): Promise<EscrowView[]> {
    const rows = await this.prisma.escrowTransaction.findMany({
      where: { OR: [{ locataireId: userId }, { proprietaireId: userId }] },
      orderBy: { createdAt: 'desc' },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    return rows.map((r) => this.toView(userId, r));
  }

  async view(userId: string, escrowId: string): Promise<EscrowView> {
    const r = await this.prisma.escrowTransaction.findUnique({
      where: { id: escrowId },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!r) throw new NotFoundException('Séquestre introuvable');
    if (r.locataireId !== userId && r.proprietaireId !== userId) {
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    }
    return this.toView(userId, r);
  }

  // ── Règlement automatique : fin de rétractation → bail actif ──────────────

  @Cron(CronExpression.EVERY_MINUTE, { name: 'escrow-settlement' })
  async settlementSweep(): Promise<void> {
    const dus = await this.prisma.escrowTransaction.findMany({
      where: {
        state: EscrowState.AVANCE_LIBEREE,
        retractationDeadline: { lt: new Date() },
      },
      select: { id: true },
    });
    for (const { id } of dus) {
      try {
        await this.finaliserBail(id);
      } catch (e) {
        this.logger.error(`Finalisation du séquestre ${id} en échec : ${(e as Error).message}`);
      }
    }
  }

  private async finaliserBail(escrowId: string): Promise<void> {
    const analytics = await this.prisma.$transaction(async (tx) => {
      const escrow = await this.lockRow(tx, escrowId);
      if (escrow.state !== EscrowState.AVANCE_LIBEREE) return null;
      await this.applyTransition(tx, escrow, EscrowState.BAIL_ACTIF, {
        evenement: EscrowEvenement.BAIL_DEMARRE,
      });
      await tx.listing.update({
        where: { id: escrow.listingId },
        data: { status: ListingStatus.LOUEE, rentedAt: new Date() },
      });
      const listing = await tx.listing.findUnique({ where: { id: escrow.listingId } });
      return { escrow, listing };
    });

    if (!analytics?.listing) return;
    const { escrow, listing } = analytics;
    const joursConclusion = Math.max(
      0,
      Math.round((Date.now() - escrow.createdAt.getTime()) / 86_400_000),
    );
    await this.prisma.transactionOutcome
      .create({
        data: {
          escrowRef: this.hashing.pseudonymise(escrow.id) ?? escrow.id,
          commune: listing.commune,
          propertyType: listing.propertyType,
          surfaceM2: listing.surfaceM2,
          loyerDemande: escrow.loyerMensuel,
          loyerConclu: escrow.loyerMensuel,
          ecartNegociation: 0,
          joursConclusion,
        },
      })
      .catch((e) => this.logger.warn(`transaction_outcome non écrit : ${(e as Error).message}`));

    await this.notifications.push(escrow.locataireId, 'ESCROW_BAIL_ACTIF', { escrowId: escrow.id });
    await this.notifications.push(escrow.proprietaireId, 'ESCROW_BAIL_ACTIF', {
      escrowId: escrow.id,
    });

    // Réputation : une location menée à terme profite aux deux parties.
    const fait = `escrow-abouti:${escrow.id}`;
    await this.score.record(escrow.locataireId, ScoreEventReason.TRANSACTION_ABOUTIE, fait);
    await this.score.record(escrow.proprietaireId, ScoreEventReason.TRANSACTION_ABOUTIE, fait);
  }

  // ── Internes ──────────────────────────────────────────────────────────────

  private recompute(escrow: {
    loyerMensuel: number;
    avance: number;
    caution: number;
  }): ReturnType<typeof calculerEscrow> {
    return calculerEscrow({
      loyerMensuel: escrow.loyerMensuel,
      avanceDemandee: escrow.avance,
      cautionDemandee: escrow.caution,
      tauxCommission: this.config.get('ESCROW_COMMISSION_RATE'),
      fraisServiceFixe: this.config.get('ESCROW_SERVICE_FEE'),
      tauxFondsGarantie: this.config.get('GUARANTEE_FUND_RATE'),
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

  /**
   * Verrouille la ligne séquestre (`SELECT ... FOR UPDATE`) pour la durée de la
   * transaction : toute autre transition concurrente attend, ce qui interdit la
   * double-libération / le double-remboursement.
   */
  private async lockRow(tx: Prisma.TransactionClient, id: string): Promise<EscrowTransaction> {
    await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM "public"."EscrowTransaction" WHERE id = ${id}::uuid FOR UPDATE`,
    );
    const row = await tx.escrowTransaction.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Séquestre introuvable');
    return row;
  }

  private async lockAndTransition(
    tx: Prisma.TransactionClient,
    id: string,
    to: EscrowState,
    evt: { evenement: string; actorId?: string; payload?: Prisma.InputJsonValue },
  ): Promise<void> {
    const row = await this.lockRow(tx, id);
    await this.applyTransition(tx, row, to, evt);
  }

  private async applyTransition(
    tx: Prisma.TransactionClient,
    escrow: { id: string; state: EscrowState },
    to: EscrowState,
    evt: { evenement: string; actorId?: string; payload?: Prisma.InputJsonValue },
  ): Promise<void> {
    try {
      appliquerTransition(escrow.state, to);
    } catch (e) {
      if (e instanceof TransitionEscrowInvalide) {
        throw new ConflictException(`Transition de séquestre impossible : ${escrow.state} → ${to}`);
      }
      throw e;
    }
    await tx.escrowTransaction.update({ where: { id: escrow.id }, data: { state: to } });
    await tx.escrowEvent.create({
      data: {
        escrowId: escrow.id,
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
    r: Prisma.EscrowTransactionGetPayload<{ include: { payments: true; events: true } }>,
  ): EscrowView {
    const b = this.recompute(r);
    return {
      id: r.id,
      listingId: r.listingId,
      role: r.locataireId === userId ? 'LOCATAIRE' : 'PROPRIETAIRE',
      state: r.state as EscrowState,
      loyerMensuel: r.loyerMensuel,
      avance: r.avance,
      caution: r.caution,
      fraisService: r.fraisService,
      commission: r.commission,
      totalADeposer: b.totalADeposer,
      netProprietaire: r.netProprietaire,
      retractationDeadline: r.retractationDeadline?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      paiements: [...r.payments]
        .sort((a, c) => a.initiatedAt.getTime() - c.initiatedAt.getTime())
        .map((p) => ({
          id: p.id,
          purpose: p.purpose,
          amount: p.amount,
          status: p.status,
          operator: p.operator,
          initiatedAt: p.initiatedAt.toISOString(),
          settledAt: p.settledAt?.toISOString() ?? null,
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
