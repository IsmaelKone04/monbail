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
import type { ReservationEscrow } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  LedgerAccount,
  ReceiptType,
  ReservationStatus,
  ScoreEventReason,
  ShortStayEscrowEvenement,
  ShortStayEscrowState,
  TransitionSejourInvalide,
  appliquerTransitionSejour,
  calculerEscrowSejour,
  joursAvantArrivee,
  politiqueRemboursement,
  transfert,
  type FundReservationInput,
  type MobileMoneyOperator,
  type ShortStayEscrowLine,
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

/**
 * Séquestre de **location meublée courte durée** (type hôtel). Sans caution :
 * le voyageur dépose le montant du séjour, les fonds sont libérés à l'hôte 24 h
 * après l'arrivée confirmée sans litige. L'annulation applique le barème de la
 * politique choisie par l'hôte (`politiqueRemboursement`).
 *
 * Mêmes garanties que le séquestre de location :
 *   - tout montant est recalculé serveur (jamais lu dans la requête) ;
 *   - toute transition s'exécute sous verrou de ligne (`SELECT ... FOR UPDATE`) ;
 *   - toute transition est journalisée + écrite au grand livre en partie double.
 */
@Injectable()
export class ShortStayEscrowService {
  private readonly logger = new Logger(ShortStayEscrowService.name);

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

  private breakdown(montantSejour: number): ReturnType<typeof calculerEscrowSejour> {
    return calculerEscrowSejour({
      montantSejour,
      tauxCommission: this.config.get('SHORT_STAY_COMMISSION_RATE'),
      fraisServiceFixe: this.config.get('SHORT_STAY_SERVICE_FEE'),
      tauxFondsGarantie: this.config.get('GUARANTEE_FUND_RATE'),
    });
  }

  /**
   * Crée le séquestre à l'acceptation de la demande par l'hôte (état INITIEE).
   * Appelé dans la transaction de `ReservationsService.decider`.
   */
  async creerPourReservation(
    tx: Prisma.TransactionClient,
    reservation: { id: string; voyageurId: string; hoteId: string; montantSejour: number },
  ): Promise<void> {
    const b = this.breakdown(reservation.montantSejour);
    await tx.reservationEscrow.create({
      data: {
        reservationId: reservation.id,
        voyageurId: reservation.voyageurId,
        hoteId: reservation.hoteId,
        state: ShortStayEscrowState.INITIEE,
        montantSejour: b.montantSejour,
        fraisService: b.fraisService,
        commission: b.commission,
        fondsGarantie: b.fondsGarantie,
        netHote: b.netHote,
        currency: this.config.get('PAYMENT_CURRENCY'),
        events: {
          create: {
            fromState: ShortStayEscrowState.INITIEE,
            toState: ShortStayEscrowState.INITIEE,
            evenement: ShortStayEscrowEvenement.DEPOT_INITIE,
            actorId: reservation.hoteId,
          },
        },
      },
    });
  }

  // ── Paiement du séjour ────────────────────────────────────────────────────

  async fund(
    userId: string,
    input: FundReservationInput,
    ctx: Ctx,
  ): Promise<{ paymentId: string; providerRef: string; state: string; redirectUrl?: string }> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: input.reservationId },
      include: { escrow: true },
    });
    if (!reservation) throw new NotFoundException('Réservation introuvable');
    if (reservation.voyageurId !== userId) {
      throw new ForbiddenException('Réservation d’un autre voyageur');
    }
    if (reservation.status !== ReservationStatus.ACCEPTEE || !reservation.escrow) {
      throw new ConflictException('Cette réservation n’est pas en attente de paiement');
    }
    if (reservation.paiementEcheanceLe && reservation.paiementEcheanceLe.getTime() < Date.now()) {
      throw new ConflictException('Le délai de paiement de cette réservation est dépassé');
    }
    const escrow = reservation.escrow;
    if (escrow.state !== ShortStayEscrowState.INITIEE) {
      throw new ConflictException(`Le paiement n’est pas possible depuis l’état ${escrow.state}`);
    }

    const b = this.breakdown(escrow.montantSejour);
    const idempotencyKey = `stay-fund:${escrow.id}`;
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
      amount: b.totalADeposer,
      currency: escrow.currency,
      operator: input.operator,
      phone: input.payerPhone,
      reference: paymentId,
      purpose: 'DEPOT_SEJOUR',
    });

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      await this.applyTransition(tx, locked, ShortStayEscrowState.PAIEMENT_EN_ATTENTE, {
        evenement: ShortStayEscrowEvenement.DEPOT_INITIE,
        actorId: userId,
      });
      await tx.payment.create({
        data: {
          id: paymentId,
          reservationEscrowId: escrow.id,
          purpose: 'DEPOT_SEJOUR',
          provider: this.provider.name,
          providerRef: init.providerRef,
          idempotencyKey,
          operator: input.operator,
          payerPhone: input.payerPhone,
          amount: b.totalADeposer,
          currency: escrow.currency,
          status: 'EN_ATTENTE',
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'STAY_ESCROW_DEPOT_INITIE',
      entityType: 'ReservationEscrow',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { paymentId, montant: b.totalADeposer, operateur: input.operator },
    });

    return {
      paymentId,
      providerRef: init.providerRef,
      state: ShortStayEscrowState.PAIEMENT_EN_ATTENTE,
      redirectUrl: init.redirectUrl,
    };
  }

  // ── Confirmations issues des webhooks ─────────────────────────────────────

  async onDepositConfirmed(paymentId: string, reportedAmount: number): Promise<void> {
    const notify = await this.prisma.$transaction<
      { voyageurId: string; hoteId: string; escrowId: string } | null
    >(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || !payment.reservationEscrowId) return null;
      if (payment.status === 'CONFIRME') return null;

      const escrow = await this.lockRow(tx, payment.reservationEscrowId);
      if (escrow.state !== ShortStayEscrowState.PAIEMENT_EN_ATTENTE) return null;

      if (reportedAmount !== payment.amount) {
        await tx.payment.update({
          where: { id: paymentId },
          data: { failureReason: `montant incohérent : ${reportedAmount} ≠ ${payment.amount}` },
        });
        this.logger.error(
          `Séquestre séjour ${escrow.id} : montant webhook ${reportedAmount} ≠ attendu ${payment.amount} — mise en revue`,
        );
        return null;
      }

      const b = this.breakdown(escrow.montantSejour);
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'CONFIRME', settledAt: new Date() },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `stay-secure:${escrow.id}`,
        reservationEscrowId: escrow.id,
        entries: transfert(
          LedgerAccount.PSP,
          LedgerAccount.SEQUESTRE,
          b.totalADeposer,
          'dépôt séquestre séjour',
        ),
        metadata: { paymentId },
      });
      await this.applyTransition(tx, escrow, ShortStayEscrowState.FONDS_SECURISES, {
        evenement: ShortStayEscrowEvenement.PAIEMENT_CONFIRME,
      });
      await tx.reservationEscrow.update({
        where: { id: escrow.id },
        data: { fondsSecurisesAt: new Date() },
      });

      const reservation = await tx.reservation.update({
        where: { id: escrow.reservationId },
        data: { status: ReservationStatus.CONFIRMEE },
      });
      // Bloque le calendrier pour la durée du séjour.
      await tx.listingAvailabilityBlock.upsert({
        where: { reservationId: reservation.id },
        create: {
          listingId: reservation.listingId,
          reservationId: reservation.id,
          dateDebut: reservation.dateArrivee,
          dateFin: reservation.dateDepart,
          origine: 'RESERVATION',
        },
        update: {},
      });
      return {
        voyageurId: escrow.voyageurId,
        hoteId: escrow.hoteId,
        escrowId: escrow.id,
      };
    });

    if (notify) {
      await this.notifications.push(notify.voyageurId, 'STAY_FONDS_SECURISES', {
        reservationEscrowId: notify.escrowId,
      });
      await this.notifications.push(notify.hoteId, 'STAY_RESERVATION_CONFIRMEE', {
        reservationEscrowId: notify.escrowId,
      });
    }
  }

  async onDepositFailed(paymentId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || !payment.reservationEscrowId || payment.status !== 'EN_ATTENTE') return;
      const escrow = await this.lockRow(tx, payment.reservationEscrowId);
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'ECHOUE', failureReason: reason },
      });
      if (escrow.state === ShortStayEscrowState.PAIEMENT_EN_ATTENTE) {
        await this.applyTransition(tx, escrow, ShortStayEscrowState.INITIEE, {
          evenement: ShortStayEscrowEvenement.PAIEMENT_ECHOUE,
        });
      }
    });
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { reservationEscrow: true },
    });
    if (p?.reservationEscrow) {
      await this.notifications.push(p.reservationEscrow.voyageurId, 'STAY_PAIEMENT_ECHOUE', {
        reservationEscrowId: p.reservationEscrow.id,
        raison: reason,
      });
    }
  }

  /** Versement sortant confirmé (libération à l'hôte ou remboursement voyageur). */
  async onPayoutConfirmed(paymentId: string, kind: 'payout' | 'refund'): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { reservationEscrow: true },
    });
    if (!payment || payment.status !== 'EN_ATTENTE') return;
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: kind === 'refund' ? 'REMBOURSE' : 'CONFIRME', settledAt: new Date() },
    });
  }

  /**
   * Versement sortant en échec chez le PSP. Les fonds restent dus : ni le grand
   * livre ni l'état du séquestre ne bougent — le versement passe en `ECHOUE` et
   * rejoint la file de régularisation admin.
   */
  async onPayoutFailed(paymentId: string, reason: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.status !== 'EN_ATTENTE') return;
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'ECHOUE', failureReason: reason.slice(0, 500) },
    });
    await this.audit.record({
      action: 'STAY_VERSEMENT_ECHEC',
      entityType: 'Payment',
      entityId: paymentId,
      metadata: {
        purpose: payment.purpose,
        montant: payment.amount,
        reservationEscrowId: payment.reservationEscrowId,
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
      `Versement ${paymentId} (${payment.purpose}) en échec : ${reason} — à régulariser`,
    );
  }

  /**
   * Versement créé `ECHOUE` d'emblée faute de compte Mobile Money pour l'hôte
   * (`donneesVersement`). On trace et on alerte l'équipe.
   */
  private async signalerVersementSansCompteMM(args: {
    paymentId: string;
    montant: number;
    reservationEscrowId: string;
    contexte: string;
  }): Promise<void> {
    await this.audit.record({
      action: 'STAY_VERSEMENT_SANS_COMPTE_MM',
      entityType: 'Payment',
      entityId: args.paymentId,
      metadata: {
        purpose: 'LIBERATION_HOTE',
        montant: args.montant,
        reservationEscrowId: args.reservationEscrowId,
        contexte: args.contexte,
      },
    });
    await this.notifyAdmins('ADMIN_VERSEMENT_ECHEC', {
      paymentId: args.paymentId,
      purpose: 'LIBERATION_HOTE',
      montant: args.montant,
      motif: MOTIF_VERSEMENT_SANS_COMPTE_MM,
    });
    this.logger.error(
      `Versement ${args.paymentId} (${args.contexte}) sans coordonnées Mobile Money — à régulariser`,
    );
  }

  // ── Confirmation d'arrivée par le voyageur ────────────────────────────────

  async confirmerArrivee(userId: string, reservationId: string, ctx: Ctx): Promise<ShortStayEscrowLine> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { escrow: true },
    });
    if (!reservation || !reservation.escrow) throw new NotFoundException('Réservation introuvable');
    if (reservation.voyageurId !== userId) {
      throw new ForbiddenException('Réservation d’un autre voyageur');
    }
    const escrow = reservation.escrow;
    if (escrow.state !== ShortStayEscrowState.FONDS_SECURISES) {
      throw new ConflictException(`Confirmation impossible depuis l’état ${escrow.state}`);
    }
    if (this.jourUTC(reservation.dateArrivee) > Date.now()) {
      throw new BadRequestException('La date d’arrivée n’est pas encore atteinte');
    }

    const delaiH = this.config.get('SHORT_STAY_RELEASE_DELAY_HOURS');
    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== ShortStayEscrowState.FONDS_SECURISES) {
        throw new ConflictException('Séjour déjà démarré');
      }
      await this.applyTransition(tx, locked, ShortStayEscrowState.SEJOUR_EN_COURS, {
        evenement: ShortStayEscrowEvenement.ARRIVEE_CONFIRMEE,
        actorId: userId,
      });
      const now = new Date();
      await tx.reservationEscrow.update({
        where: { id: escrow.id },
        data: {
          arriveeConfirmeeAt: now,
          liberationPrevueLe: new Date(now.getTime() + delaiH * 3_600_000),
        },
      });
      await tx.reservation.update({
        where: { id: reservation.id },
        data: { status: ReservationStatus.EN_COURS },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'STAY_ARRIVEE_CONFIRMEE',
      entityType: 'ReservationEscrow',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    await this.notifications.push(escrow.hoteId, 'STAY_ARRIVEE_CONFIRMEE', {
      reservationEscrowId: escrow.id,
    });
    return this.line(escrow.id);
  }

  // ── Annulation ───────────────────────────────────────────────────────────

  /** Annulation par le voyageur : barème de la politique choisie par l'hôte. */
  async annulerParVoyageur(
    userId: string,
    reservationId: string,
    motif: string | undefined,
    ctx: Ctx,
  ): Promise<ShortStayEscrowLine | null> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { escrow: true },
    });
    if (!reservation) throw new NotFoundException('Réservation introuvable');
    if (reservation.voyageurId !== userId) {
      throw new ForbiddenException('Réservation d’un autre voyageur');
    }

    // Avant paiement : simple bascule de statut, rien à rembourser.
    if (
      !reservation.escrow ||
      reservation.escrow.state === ShortStayEscrowState.INITIEE ||
      reservation.escrow.state === ShortStayEscrowState.PAIEMENT_EN_ATTENTE
    ) {
      const annulablesAvantPaiement: ReservationStatus[] = [
        ReservationStatus.DEMANDE,
        ReservationStatus.ACCEPTEE,
      ];
      if (!annulablesAvantPaiement.includes(reservation.status as ReservationStatus)) {
        throw new ConflictException('Cette réservation ne peut plus être annulée');
      }
      await this.prisma.$transaction(async (tx) => {
        if (reservation.escrow) {
          const locked = await this.lockRow(tx, reservation.escrow.id);
          if (locked.state !== ShortStayEscrowState.CLOTUREE) {
            await this.applyTransition(tx, locked, ShortStayEscrowState.CLOTUREE, {
              evenement: ShortStayEscrowEvenement.ANNULATION_VOYAGEUR,
              actorId: userId,
            });
          }
        }
        await tx.reservation.update({
          where: { id: reservation.id },
          data: {
            status: ReservationStatus.ANNULEE_VOYAGEUR,
            annuleeLe: new Date(),
            motifDecision: motif ?? null,
          },
        });
        await tx.listingAvailabilityBlock.deleteMany({ where: { reservationId: reservation.id } });
      });
      await this.notifications.push(reservation.hoteId, 'STAY_ANNULEE_VOYAGEUR', {
        reservationId: reservation.id,
      });
      return reservation.escrow ? this.line(reservation.escrow.id) : null;
    }

    const escrow = reservation.escrow;
    if (escrow.state !== ShortStayEscrowState.FONDS_SECURISES) {
      throw new ConflictException(
        `Annulation impossible depuis l’état ${escrow.state} — passez par un litige`,
      );
    }

    const jours = joursAvantArrivee(this.dateISO(reservation.dateArrivee));
    const repartition = politiqueRemboursement(reservation.politiqueAnnulation, jours, {
      montantSejour: escrow.montantSejour,
      fraisService: escrow.fraisService,
      tauxCommission: this.config.get('SHORT_STAY_COMMISSION_RATE'),
    });

    const depot = await this.prisma.payment.findFirst({
      where: { reservationEscrowId: escrow.id, purpose: 'DEPOT_SEJOUR', status: 'CONFIRME' },
      orderBy: { settledAt: 'desc' },
    });
    const beneficiaire =
      repartition.versementHote > 0 ? await this.beneficiairePayout(escrow.hoteId) : null;

    const refundId = randomUUID();
    const payoutHoteId = randomUUID();
    const initRefund =
      repartition.remboursementVoyageur > 0 && depot?.operator && depot.payerPhone
        ? await this.provider.initiate({
            amount: repartition.remboursementVoyageur,
            currency: escrow.currency,
            operator: depot.operator,
            phone: depot.payerPhone,
            reference: refundId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };
    const initHote =
      beneficiaire && repartition.versementHote > 0
        ? await this.provider.initiate({
            amount: repartition.versementHote,
            currency: escrow.currency,
            operator: beneficiaire.operator,
            phone: beneficiaire.phone,
            reference: payoutHoteId,
            purpose: 'LIBERATION_HOTE',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== ShortStayEscrowState.FONDS_SECURISES) {
        throw new ConflictException('Séquestre déjà avancé');
      }
      const entries = [
        ...(repartition.remboursementVoyageur > 0
          ? transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.VOYAGEUR,
              repartition.remboursementVoyageur,
              'annulation — remboursement voyageur',
            )
          : []),
        ...(repartition.versementHote > 0
          ? transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.HOTE,
              repartition.versementHote,
              'annulation — dédommagement hôte',
            )
          : []),
        ...(repartition.produitMonbail > 0
          ? transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.COMMISSION_MONBAIL,
              repartition.produitMonbail,
              'annulation — frais + commission retenue',
            )
          : []),
      ];
      await this.ledger.postEntries(tx, {
        idempotencyKey: `stay-cancel:${escrow.id}`,
        reservationEscrowId: escrow.id,
        entries,
        metadata: { politique: reservation.politiqueAnnulation, jours, ...repartition },
      });
      await this.applyTransition(tx, locked, ShortStayEscrowState.ANNULATION_REMBOURSEMENT, {
        evenement: ShortStayEscrowEvenement.ANNULATION_VOYAGEUR,
        actorId: userId,
        payload: { jours, ...repartition, motif: motif ?? null },
      });
      await this.applyTransition(
        tx,
        { id: escrow.id, state: ShortStayEscrowState.ANNULATION_REMBOURSEMENT },
        ShortStayEscrowState.CLOTUREE,
        { evenement: ShortStayEscrowEvenement.CLOTURE },
      );
      await tx.reservationEscrow.update({
        where: { id: escrow.id },
        data: { clotureeAt: new Date(), annulationMotif: motif ?? null },
      });
      await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: ReservationStatus.ANNULEE_VOYAGEUR,
          annuleeLe: new Date(),
          motifDecision: motif ?? null,
        },
      });
      await tx.listingAvailabilityBlock.deleteMany({ where: { reservationId: reservation.id } });
      if (repartition.remboursementVoyageur > 0 && depot?.operator && depot.payerPhone) {
        await tx.payment.create({
          data: {
            id: refundId,
            reservationEscrowId: escrow.id,
            purpose: 'REMBOURSEMENT',
            provider: this.provider.name,
            providerRef: initRefund.providerRef,
            idempotencyKey: `stay-cancel-refund:${escrow.id}`,
            operator: depot.operator,
            payerPhone: depot.payerPhone,
            amount: repartition.remboursementVoyageur,
            currency: escrow.currency,
            status: 'EN_ATTENTE',
          },
        });
      }
      if (repartition.versementHote > 0) {
        await tx.payment.create({
          data: donneesVersement({
            id: payoutHoteId,
            purpose: 'LIBERATION_HOTE',
            provider: this.provider.name,
            idempotencyKey: `stay-cancel-hote:${escrow.id}`,
            amount: repartition.versementHote,
            currency: escrow.currency,
            providerRef: initHote.providerRef,
            beneficiaire,
            cible: { reservationEscrowId: escrow.id },
          }),
        });
      }
    });

    await this.audit.record({
      actorId: userId,
      action: 'STAY_ANNULEE_VOYAGEUR',
      entityType: 'ReservationEscrow',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { jours, ...repartition },
    });
    await this.notifications.push(escrow.hoteId, 'STAY_ANNULEE_VOYAGEUR', {
      reservationEscrowId: escrow.id,
    });
    await this.notifications.push(escrow.voyageurId, 'STAY_REMBOURSEMENT', {
      reservationEscrowId: escrow.id,
      montant: repartition.remboursementVoyageur,
    });
    if (!beneficiaire && repartition.versementHote > 0) {
      await this.signalerVersementSansCompteMM({
        paymentId: payoutHoteId,
        montant: repartition.versementHote,
        reservationEscrowId: escrow.id,
        contexte: `annulation du séjour ${escrow.id}`,
      });
    }
    return this.line(escrow.id);
  }

  /** Annulation par l'hôte : remboursement intégral du voyageur + pénalité de réputation. */
  async annulerParHote(
    userId: string,
    reservationId: string,
    motif: string,
    ctx: Ctx,
  ): Promise<ShortStayEscrowLine | null> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { escrow: true },
    });
    if (!reservation) throw new NotFoundException('Réservation introuvable');
    if (reservation.hoteId !== userId) throw new ForbiddenException('Réservation d’un autre hôte');
    const nonAnnulables: ReservationStatus[] = [
      ReservationStatus.TERMINEE,
      ReservationStatus.REFUSEE,
      ReservationStatus.EXPIREE,
      ReservationStatus.ANNULEE_HOTE,
      ReservationStatus.ANNULEE_VOYAGEUR,
    ];
    if (nonAnnulables.includes(reservation.status as ReservationStatus)) {
      throw new ConflictException('Cette réservation ne peut plus être annulée');
    }

    const escrow = reservation.escrow;
    const fondsSecurises = escrow?.state === ShortStayEscrowState.FONDS_SECURISES;

    const depot = fondsSecurises
      ? await this.prisma.payment.findFirst({
          where: { reservationEscrowId: escrow!.id, purpose: 'DEPOT_SEJOUR', status: 'CONFIRME' },
          orderBy: { settledAt: 'desc' },
        })
      : null;
    const refundId = randomUUID();
    const initRefund =
      fondsSecurises && depot?.operator && depot.payerPhone
        ? await this.provider.initiate({
            amount: escrow!.montantSejour + escrow!.fraisService,
            currency: escrow!.currency,
            operator: depot.operator,
            phone: depot.payerPhone,
            reference: refundId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      if (escrow) {
        const locked = await this.lockRow(tx, escrow.id);
        if (locked.state === ShortStayEscrowState.FONDS_SECURISES) {
          await this.ledger.postEntries(tx, {
            idempotencyKey: `stay-hote-cancel:${escrow.id}`,
            reservationEscrowId: escrow.id,
            entries: transfert(
              LedgerAccount.SEQUESTRE,
              LedgerAccount.VOYAGEUR,
              locked.montantSejour + locked.fraisService,
              'annulation hôte — remboursement intégral',
            ),
          });
          await this.applyTransition(tx, locked, ShortStayEscrowState.ANNULATION_REMBOURSEMENT, {
            evenement: ShortStayEscrowEvenement.ANNULATION_HOTE,
            actorId: userId,
            payload: { motif },
          });
          await this.applyTransition(
            tx,
            { id: escrow.id, state: ShortStayEscrowState.ANNULATION_REMBOURSEMENT },
            ShortStayEscrowState.CLOTUREE,
            { evenement: ShortStayEscrowEvenement.CLOTURE },
          );
          await tx.reservationEscrow.update({
            where: { id: escrow.id },
            data: { clotureeAt: new Date(), annulationMotif: motif },
          });
          if (depot?.operator && depot.payerPhone) {
            await tx.payment.create({
              data: {
                id: refundId,
                reservationEscrowId: escrow.id,
                purpose: 'REMBOURSEMENT',
                provider: this.provider.name,
                providerRef: initRefund.providerRef,
                idempotencyKey: `stay-hote-cancel-refund:${escrow.id}`,
                operator: depot.operator,
                payerPhone: depot.payerPhone,
                amount: locked.montantSejour + locked.fraisService,
                currency: escrow.currency,
                status: 'EN_ATTENTE',
              },
            });
          }
        } else if (locked.state === ShortStayEscrowState.INITIEE) {
          await this.applyTransition(tx, locked, ShortStayEscrowState.CLOTUREE, {
            evenement: ShortStayEscrowEvenement.ANNULATION_HOTE,
            actorId: userId,
            payload: { motif },
          });
        }
      }
      await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: ReservationStatus.ANNULEE_HOTE,
          annuleeLe: new Date(),
          motifDecision: motif,
        },
      });
      await tx.listingAvailabilityBlock.deleteMany({ where: { reservationId: reservation.id } });
    });

    await this.audit.record({
      actorId: userId,
      action: 'STAY_ANNULEE_HOTE',
      entityType: 'Reservation',
      entityId: reservation.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif },
    });
    await this.notifications.push(reservation.voyageurId, 'STAY_ANNULEE_HOTE', {
      reservationId: reservation.id,
    });
    await this.score.record(
      reservation.hoteId,
      ScoreEventReason.LITIGE_PERDU,
      `stay-hote-annule:${reservation.id}`,
    );
    return escrow ? this.line(escrow.id) : null;
  }

  // ── Litige ───────────────────────────────────────────────────────────────

  async ouvrirLitige(
    userId: string,
    reservationId: string,
    motif: string,
    ctx: Ctx,
  ): Promise<ShortStayEscrowLine> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { escrow: true },
    });
    if (!reservation || !reservation.escrow) throw new NotFoundException('Réservation introuvable');
    if (userId !== reservation.voyageurId && userId !== reservation.hoteId) {
      throw new ForbiddenException('Vous n’êtes pas partie à cette réservation');
    }
    const escrow = reservation.escrow;
    const ouvrables: string[] = [
      ShortStayEscrowState.FONDS_SECURISES,
      ShortStayEscrowState.SEJOUR_EN_COURS,
    ];
    if (!ouvrables.includes(escrow.state)) {
      throw new ConflictException(`Aucun litige possible depuis l’état ${escrow.state}`);
    }

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      await this.applyTransition(tx, locked, ShortStayEscrowState.LITIGE, {
        evenement: ShortStayEscrowEvenement.LITIGE_OUVERT,
        actorId: userId,
        payload: { motif },
      });
      await tx.reservationEscrow.update({
        where: { id: escrow.id },
        data: { annulationMotif: motif.slice(0, 500) },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'STAY_LITIGE_OUVERT',
      entityType: 'ReservationEscrow',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif },
    });
    const autre = userId === reservation.voyageurId ? reservation.hoteId : reservation.voyageurId;
    await this.notifications.push(autre, 'STAY_LITIGE_OUVERT', { reservationEscrowId: escrow.id });
    await this.notifyAdmins('STAY_LITIGE_A_ARBITRER', { reservationEscrowId: escrow.id });
    return this.line(escrow.id);
  }

  /** Arbitrage admin d'un litige de séjour. */
  async arbitrer(
    adminId: string,
    reservationEscrowId: string,
    issue: 'LIBERER_HOTE' | 'REMBOURSER_VOYAGEUR' | 'PARTAGE',
    partHote: number | undefined,
    motivation: string,
    ctx: Ctx,
  ): Promise<ShortStayEscrowLine> {
    const escrow = await this.prisma.reservationEscrow.findUnique({
      where: { id: reservationEscrowId },
      include: { reservation: true },
    });
    if (!escrow) throw new NotFoundException('Séquestre introuvable');
    if (escrow.state !== ShortStayEscrowState.LITIGE) {
      throw new ConflictException('Ce séquestre n’est pas en litige');
    }

    const soldes = await this.ledger.soldesReservationEscrow(escrow.id);
    const reste = Math.max(0, soldes[LedgerAccount.SEQUESTRE] ?? 0);
    const frac =
      issue === 'LIBERER_HOTE' ? 1 : issue === 'REMBOURSER_VOYAGEUR' ? 0 : (partHote ?? 0);
    const montantHote = Math.round(reste * frac);
    const montantVoyageur = reste - montantHote;

    const beneficiaire = montantHote > 0 ? await this.beneficiairePayout(escrow.hoteId) : null;
    const depot =
      montantVoyageur > 0
        ? await this.prisma.payment.findFirst({
            where: { reservationEscrowId: escrow.id, purpose: 'DEPOT_SEJOUR', status: 'CONFIRME' },
            orderBy: { settledAt: 'desc' },
          })
        : null;
    const payoutHoteId = randomUUID();
    const refundId = randomUUID();
    const initHote =
      beneficiaire && montantHote > 0
        ? await this.provider.initiate({
            amount: montantHote,
            currency: escrow.currency,
            operator: beneficiaire.operator,
            phone: beneficiaire.phone,
            reference: payoutHoteId,
            purpose: 'LIBERATION_HOTE',
            payout: true,
          })
        : { providerRef: '' };
    const initVoyageur =
      depot?.operator && depot.payerPhone && montantVoyageur > 0
        ? await this.provider.initiate({
            amount: montantVoyageur,
            currency: escrow.currency,
            operator: depot.operator,
            phone: depot.payerPhone,
            reference: refundId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrow.id);
      if (locked.state !== ShortStayEscrowState.LITIGE) {
        throw new ConflictException('Litige déjà tranché');
      }
      if (reste > 0) {
        await this.ledger.postEntries(tx, {
          idempotencyKey: `stay-arbitrage:${escrow.id}`,
          reservationEscrowId: escrow.id,
          entries: [
            ...(montantHote > 0
              ? transfert(LedgerAccount.SEQUESTRE, LedgerAccount.HOTE, montantHote, 'arbitrage — part hôte')
              : []),
            ...(montantVoyageur > 0
              ? transfert(
                  LedgerAccount.SEQUESTRE,
                  LedgerAccount.VOYAGEUR,
                  montantVoyageur,
                  'arbitrage — part voyageur',
                )
              : []),
          ],
          metadata: { issue, montantHote, montantVoyageur },
        });
      }
      const cible =
        issue === 'REMBOURSER_VOYAGEUR'
          ? ShortStayEscrowState.ANNULATION_REMBOURSEMENT
          : ShortStayEscrowState.FONDS_LIBERES;
      await this.applyTransition(tx, locked, cible, {
        evenement:
          issue === 'REMBOURSER_VOYAGEUR'
            ? ShortStayEscrowEvenement.ARBITRAGE_VOYAGEUR
            : ShortStayEscrowEvenement.ARBITRAGE_HOTE,
        actorId: adminId,
        payload: { issue, montantHote, montantVoyageur, motivation },
      });
      await this.applyTransition(
        tx,
        { id: escrow.id, state: cible },
        ShortStayEscrowState.CLOTUREE,
        { evenement: ShortStayEscrowEvenement.CLOTURE },
      );
      await tx.reservationEscrow.update({
        where: { id: escrow.id },
        data: { clotureeAt: new Date(), fondsLiberesAt: montantHote > 0 ? new Date() : null },
      });
      await tx.reservation.update({
        where: { id: escrow.reservationId },
        data: {
          status:
            issue === 'REMBOURSER_VOYAGEUR'
              ? ReservationStatus.ANNULEE_VOYAGEUR
              : ReservationStatus.TERMINEE,
        },
      });
      await tx.listingAvailabilityBlock.deleteMany({
        where: { reservationId: escrow.reservationId },
      });
      if (montantHote > 0) {
        await tx.payment.create({
          data: donneesVersement({
            id: payoutHoteId,
            purpose: 'LIBERATION_HOTE',
            provider: this.provider.name,
            idempotencyKey: `stay-arb-hote:${escrow.id}`,
            amount: montantHote,
            currency: escrow.currency,
            providerRef: initHote.providerRef,
            beneficiaire,
            cible: { reservationEscrowId: escrow.id },
          }),
        });
      }
      if (depot?.operator && depot.payerPhone && montantVoyageur > 0) {
        await tx.payment.create({
          data: {
            id: refundId,
            reservationEscrowId: escrow.id,
            purpose: 'REMBOURSEMENT',
            provider: this.provider.name,
            providerRef: initVoyageur.providerRef,
            idempotencyKey: `stay-arb-voyageur:${escrow.id}`,
            operator: depot.operator,
            payerPhone: depot.payerPhone,
            amount: montantVoyageur,
            currency: escrow.currency,
            status: 'EN_ATTENTE',
          },
        });
      }
    });

    await this.audit.record({
      actorId: adminId,
      action: 'STAY_ARBITRE',
      entityType: 'ReservationEscrow',
      entityId: escrow.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { issue, montantHote, montantVoyageur, motivation },
    });
    await this.notifications.push(escrow.voyageurId, 'STAY_ARBITRE', { reservationEscrowId: escrow.id });
    await this.notifications.push(escrow.hoteId, 'STAY_ARBITRE', { reservationEscrowId: escrow.id });
    if (!beneficiaire && montantHote > 0) {
      await this.signalerVersementSansCompteMM({
        paymentId: payoutHoteId,
        montant: montantHote,
        reservationEscrowId: escrow.id,
        contexte: `arbitrage du séjour ${escrow.id}`,
      });
    }
    const fait = `stay-arbitrage:${escrow.id}`;
    if (issue === 'LIBERER_HOTE') {
      await this.score.record(escrow.hoteId, ScoreEventReason.LITIGE_GAGNE, fait);
      await this.score.record(escrow.voyageurId, ScoreEventReason.LITIGE_PERDU, fait);
    } else if (issue === 'REMBOURSER_VOYAGEUR') {
      await this.score.record(escrow.voyageurId, ScoreEventReason.LITIGE_GAGNE, fait);
      await this.score.record(escrow.hoteId, ScoreEventReason.LITIGE_PERDU, fait);
    }
    return this.line(escrow.id);
  }

  // ── Balayages automatiques ───────────────────────────────────────────────

  /** Libère les fonds à l'hôte 24 h après l'arrivée confirmée, sans litige. */
  @Cron(CronExpression.EVERY_MINUTE, { name: 'stay-escrow-release' })
  async libererSejours(): Promise<void> {
    const dus = await this.prisma.reservationEscrow.findMany({
      where: {
        state: ShortStayEscrowState.SEJOUR_EN_COURS,
        liberationPrevueLe: { lt: new Date() },
      },
      select: { id: true },
    });
    for (const { id } of dus) {
      try {
        await this.libererUnSejour(id);
      } catch (e) {
        this.logger.error(`Libération du séjour ${id} en échec : ${(e as Error).message}`);
      }
    }
  }

  private async libererUnSejour(escrowId: string): Promise<void> {
    const b0 = await this.prisma.reservationEscrow.findUnique({ where: { id: escrowId } });
    if (!b0 || b0.state !== ShortStayEscrowState.SEJOUR_EN_COURS) return;
    const b = this.breakdown(b0.montantSejour);

    const beneficiaire = await this.beneficiairePayout(b0.hoteId);
    const payoutId = randomUUID();
    const init = beneficiaire
      ? await this.provider.initiate({
          amount: b.netHote,
          currency: b0.currency,
          operator: beneficiaire.operator,
          phone: beneficiaire.phone,
          reference: payoutId,
          purpose: 'LIBERATION_HOTE',
          payout: true,
        })
      : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, escrowId);
      if (locked.state !== ShortStayEscrowState.SEJOUR_EN_COURS) return;
      await this.ledger.postEntries(tx, {
        idempotencyKey: `stay-release:${escrowId}`,
        reservationEscrowId: escrowId,
        entries: [
          ...transfert(LedgerAccount.SEQUESTRE, LedgerAccount.HOTE, b.netHote, 'produit du séjour hôte'),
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
      await this.applyTransition(tx, locked, ShortStayEscrowState.FONDS_LIBERES, {
        evenement: ShortStayEscrowEvenement.SEJOUR_LIBERE,
      });
      await this.applyTransition(
        tx,
        { id: escrowId, state: ShortStayEscrowState.FONDS_LIBERES },
        ShortStayEscrowState.CLOTUREE,
        { evenement: ShortStayEscrowEvenement.CLOTURE },
      );
      await tx.reservationEscrow.update({
        where: { id: escrowId },
        data: { fondsLiberesAt: new Date(), clotureeAt: new Date() },
      });
      await tx.reservation.update({
        where: { id: locked.reservationId },
        data: { status: ReservationStatus.TERMINEE },
      });
      // Le séjour est terminé : le créneau du calendrier n'a plus lieu d'être.
      await tx.listingAvailabilityBlock.deleteMany({
        where: { reservationId: locked.reservationId },
      });
      await tx.guaranteeFundEntry.create({
        data: {
          type: 'PRELEVEMENT_COMMISSION',
          montant: b.fondsGarantie,
          motif: `séjour ${escrowId}`,
        },
      });
      await tx.payment.create({
        data: donneesVersement({
          id: payoutId,
          purpose: 'LIBERATION_HOTE',
          provider: this.provider.name,
          idempotencyKey: `stay-payout:${escrowId}`,
          amount: b.netHote,
          currency: b0.currency,
          providerRef: init.providerRef,
          beneficiaire,
          cible: { reservationEscrowId: escrowId },
        }),
      });
    });

    await this.notifications.push(b0.hoteId, 'STAY_FONDS_LIBERES', { reservationEscrowId: escrowId });
    await this.notifications.push(b0.voyageurId, 'STAY_TERMINE', { reservationEscrowId: escrowId });
    const fait = `stay-abouti:${escrowId}`;
    await this.score.record(b0.voyageurId, ScoreEventReason.TRANSACTION_ABOUTIE, fait);
    await this.score.record(b0.hoteId, ScoreEventReason.TRANSACTION_ABOUTIE, fait);
    await this.receipts
      .emit({
        userId: b0.hoteId,
        type: ReceiptType.COMMISSION_SEQUESTRE_LOCATION,
        montantTTC: b.commission + b.fraisService,
        lignes: [
          { libelle: 'Commission de séjour courte durée', montantHT: b.commission },
          { libelle: 'Frais de service', montantHT: b.fraisService },
        ],
      })
      .catch((e) => this.logger.warn(`Reçu séjour non émis : ${(e as Error).message}`));
    if (!beneficiaire) {
      await this.signalerVersementSansCompteMM({
        paymentId: payoutId,
        montant: b.netHote,
        reservationEscrowId: escrowId,
        contexte: `libération du séjour ${escrowId}`,
      });
    }
  }

  /** Expire les réservations acceptées mais non payées dans le délai. */
  @Cron(CronExpression.EVERY_MINUTE, { name: 'stay-reservation-expiry' })
  async expirerReservations(): Promise<void> {
    const dues = await this.prisma.reservation.findMany({
      where: {
        status: ReservationStatus.ACCEPTEE,
        paiementEcheanceLe: { lt: new Date() },
      },
      include: { escrow: true },
    });
    for (const r of dues) {
      try {
        await this.prisma.$transaction(async (tx) => {
          if (r.escrow && r.escrow.state === ShortStayEscrowState.INITIEE) {
            await this.applyTransition(tx, r.escrow, ShortStayEscrowState.CLOTUREE, {
              evenement: ShortStayEscrowEvenement.CLOTURE,
            });
          }
          await tx.reservation.update({
            where: { id: r.id },
            data: { status: ReservationStatus.EXPIREE },
          });
          await tx.listingAvailabilityBlock.deleteMany({ where: { reservationId: r.id } });
        });
        await this.notifications.push(r.voyageurId, 'STAY_RESERVATION_EXPIREE', { reservationId: r.id });
        await this.notifications.push(r.hoteId, 'STAY_RESERVATION_EXPIREE', { reservationId: r.id });
      } catch (e) {
        this.logger.error(`Expiration de la réservation ${r.id} en échec : ${(e as Error).message}`);
      }
    }
  }

  // ── Lecture ──────────────────────────────────────────────────────────────

  async line(escrowId: string): Promise<ShortStayEscrowLine> {
    const e = await this.prisma.reservationEscrow.findUnique({
      where: { id: escrowId },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!e) throw new NotFoundException('Séquestre introuvable');
    const b = this.breakdown(e.montantSejour);
    return {
      state: e.state as ShortStayEscrowLine['state'],
      montantSejour: e.montantSejour,
      fraisService: e.fraisService,
      commission: e.commission,
      totalADeposer: b.totalADeposer,
      netHote: e.netHote,
      arriveeConfirmeeAt: e.arriveeConfirmeeAt?.toISOString() ?? null,
      liberationPrevueLe: e.liberationPrevueLe?.toISOString() ?? null,
      paiements: [...e.payments]
        .sort((a, c) => a.initiatedAt.getTime() - c.initiatedAt.getTime())
        .map((p) => ({
          id: p.id,
          purpose: p.purpose,
          amount: p.amount,
          status: p.status,
          initiatedAt: p.initiatedAt.toISOString(),
        })),
      evenements: e.events.map((ev) => ({
        de: ev.fromState,
        vers: ev.toState,
        evenement: ev.evenement,
        le: ev.createdAt.toISOString(),
      })),
    };
  }

  async adminList(state?: ShortStayEscrowState): Promise<Array<ShortStayEscrowLine & { id: string; reservationId: string }>> {
    const rows = await this.prisma.reservationEscrow.findMany({
      where: state ? { state } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { id: true, reservationId: true },
    });
    return Promise.all(
      rows.map(async (r) => ({ id: r.id, reservationId: r.reservationId, ...(await this.line(r.id)) })),
    );
  }

  // ── Internes ─────────────────────────────────────────────────────────────

  private dateISO(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  private jourUTC(d: Date): number {
    return Date.parse(`${this.dateISO(d)}T00:00:00.000Z`);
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
    const admins = await this.prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    await Promise.all(admins.map((a) => this.notifications.push(a.id, template, payload)));
  }

  private async lockRow(tx: Prisma.TransactionClient, id: string): Promise<ReservationEscrow> {
    await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM "public"."ReservationEscrow" WHERE id = ${id}::uuid FOR UPDATE`,
    );
    const row = await tx.reservationEscrow.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Séquestre introuvable');
    return row;
  }

  private async applyTransition(
    tx: Prisma.TransactionClient,
    escrow: { id: string; state: ShortStayEscrowState | string },
    to: ShortStayEscrowState,
    evt: { evenement: string; actorId?: string; payload?: Prisma.InputJsonValue },
  ): Promise<void> {
    try {
      appliquerTransitionSejour(escrow.state as ShortStayEscrowState, to);
    } catch (e) {
      if (e instanceof TransitionSejourInvalide) {
        throw new ConflictException(
          `Transition de séquestre courte durée impossible : ${escrow.state} → ${to}`,
        );
      }
      throw e;
    }
    await tx.reservationEscrow.update({ where: { id: escrow.id }, data: { state: to } });
    await tx.reservationEscrowEvent.create({
      data: {
        reservationEscrowId: escrow.id,
        fromState: escrow.state as ShortStayEscrowState,
        toState: to,
        evenement: evt.evenement,
        actorId: evt.actorId ?? null,
        payload: evt.payload,
      },
    });
  }
}
