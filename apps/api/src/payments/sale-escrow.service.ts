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
import type { SaleEscrowTransaction } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  LedgerAccount,
  ListingStatus,
  ReceiptType,
  SaleEscrowEvenement,
  SaleEscrowState,
  TransactionType,
  TransitionVenteInvalide,
  UserRole,
  appliquerTransitionVente,
  calculerSequestreVente,
  transfert,
  type AnnulerVenteInput,
  type EnregistrerCompromisInput,
  type FundArrhesInput,
  type MarquerActeNotarieInput,
  type SaleEscrowDetail,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { AppConfigService } from '../config/config.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ReceiptService } from '../billing/receipt.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LedgerService } from './ledger.service.js';
import { donneesVersement, MOTIF_VERSEMENT_SANS_COMPTE_MM } from './payout-record.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './providers/payment-provider.js';

type Ctx = { ip: string | null; userAgent: string | null };

/** Contrat partagé avec le web/mobile (voir `@monbail/domain`). */
export type SaleEscrowView = SaleEscrowDetail;

/**
 * Séquestre de **vente** — flux distinct de la location. Les arrhes sécurisent
 * l'engagement ; la libération du net au vendeur est adossée à la constatation
 * de l'acte notarié par un administrateur. Montants libres.
 */
@Injectable()
export class SaleEscrowService {
  private readonly logger = new Logger(SaleEscrowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly receipts: ReceiptService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  async open(userId: string, listingId: string, ctx: Ctx): Promise<SaleEscrowView> {
    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.transactionType !== TransactionType.VENTE) {
      throw new BadRequestException('Cette annonce n’est pas une vente');
    }
    if (listing.status !== ListingStatus.PUBLIEE) {
      throw new ConflictException('Cette annonce n’est pas disponible');
    }
    if (listing.ownerId === userId) {
      throw new ForbiddenException('Vous ne pouvez pas acheter votre propre bien');
    }
    if (listing.prixVente == null)
      throw new BadRequestException('L’annonce ne précise pas de prix de vente');

    const dejaEnCours = await this.prisma.saleEscrowTransaction.findFirst({
      where: {
        listingId,
        acheteurId: userId,
        state: { notIn: [SaleEscrowState.CLOTUREE, SaleEscrowState.ANNULEE_REMBOURSEMENT] },
      },
      select: { id: true },
    });
    if (dejaEnCours) throw new ConflictException('Un séquestre de vente est déjà en cours');

    const b = this.breakdown(listing.prixVente);
    const sale = await this.prisma.saleEscrowTransaction.create({
      data: {
        listingId,
        acheteurId: userId,
        vendeurId: listing.ownerId,
        state: SaleEscrowState.INITIEE,
        prixVente: b.prixVente,
        arrhes: b.arrhes,
        fraisService: b.fraisService,
        commission: b.commission,
        fondsGarantie: b.fondsGarantie,
        soldeChezNotaire: b.soldeChezNotaire,
        currency: this.config.get('PAYMENT_CURRENCY'),
        events: {
          create: {
            fromState: SaleEscrowState.INITIEE,
            toState: SaleEscrowState.INITIEE,
            evenement: SaleEscrowEvenement.ARRHES_INITIEES,
            actorId: userId,
          },
        },
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'VENTE_SEQUESTRE_OUVERT',
      entityType: 'SaleEscrowTransaction',
      entityId: sale.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { listingId, arrhes: b.arrhes },
    });
    await this.notifications.push(listing.ownerId, 'VENTE_SEQUESTRE_OUVERT', {
      saleEscrowId: sale.id,
    });
    return this.view(userId, sale.id);
  }

  async fundArrhes(
    userId: string,
    input: FundArrhesInput,
    ctx: Ctx,
  ): Promise<{ paymentId: string; providerRef: string; redirectUrl?: string }> {
    const sale = await this.prisma.saleEscrowTransaction.findUnique({
      where: { id: input.saleEscrowId },
    });
    if (!sale) throw new NotFoundException('Séquestre introuvable');
    if (sale.acheteurId !== userId) throw new ForbiddenException('Séquestre d’un autre acheteur');
    if (sale.state !== SaleEscrowState.INITIEE) {
      throw new ConflictException(`Dépôt des arrhes impossible depuis l’état ${sale.state}`);
    }

    const idempotencyKey = `sale-fund:${sale.id}`;
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey } });
    if (existing && existing.status === 'EN_ATTENTE') {
      return { paymentId: existing.id, providerRef: existing.providerRef ?? '' };
    }

    const total = sale.arrhes + sale.fraisService;
    const paymentId = randomUUID();
    const init = await this.provider.initiate({
      amount: total,
      currency: sale.currency,
      operator: input.operator,
      phone: input.payerPhone,
      reference: paymentId,
      purpose: 'DEPOT_ARRHES',
    });

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, sale.id);
      await this.applyTransition(tx, locked, SaleEscrowState.ARRHES_EN_ATTENTE, {
        evenement: SaleEscrowEvenement.ARRHES_INITIEES,
        actorId: userId,
      });
      await tx.payment.create({
        data: {
          id: paymentId,
          saleEscrowId: sale.id,
          purpose: 'DEPOT_ARRHES',
          provider: this.provider.name,
          providerRef: init.providerRef,
          idempotencyKey,
          operator: input.operator,
          payerPhone: input.payerPhone,
          amount: total,
          currency: sale.currency,
          status: 'EN_ATTENTE',
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'VENTE_ARRHES_INITIEES',
      entityType: 'SaleEscrowTransaction',
      entityId: sale.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { paymentId, montant: total },
    });
    return { paymentId, providerRef: init.providerRef, redirectUrl: init.redirectUrl };
  }

  // ── Confirmations webhook ────────────────────────────────────────────────

  async onArrhesConfirmed(paymentId: string, reportedAmount: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment?.saleEscrowId || payment.status === 'CONFIRME') return;
      const sale = await this.lockRow(tx, payment.saleEscrowId);
      if (sale.state !== SaleEscrowState.ARRHES_EN_ATTENTE) return;

      if (reportedAmount !== payment.amount) {
        await tx.payment.update({
          where: { id: paymentId },
          data: { failureReason: `montant incohérent : ${reportedAmount} ≠ ${payment.amount}` },
        });
        this.logger.error(`Vente ${sale.id} : montant webhook incohérent — mise en revue`);
        await this.audit.record({
          action: 'VENTE_MONTANT_INCOHERENT',
          entityType: 'SaleEscrowTransaction',
          entityId: sale.id,
          metadata: { paymentId, reportedAmount, expected: payment.amount },
        });
        return;
      }

      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'CONFIRME', settledAt: new Date() },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `sale-secure:${sale.id}`,
        saleEscrowId: sale.id,
        entries: transfert(
          LedgerAccount.PSP,
          LedgerAccount.SEQUESTRE,
          payment.amount,
          'dépôt arrhes vente',
        ),
        metadata: { paymentId },
      });
      await this.applyTransition(tx, sale, SaleEscrowState.ARRHES_SECURISEES, {
        evenement: SaleEscrowEvenement.ARRHES_CONFIRMEES,
      });
      await tx.saleEscrowTransaction.update({
        where: { id: sale.id },
        data: { arrhesSecuriseesAt: new Date() },
      });
      await tx.listing.update({
        where: { id: sale.listingId },
        data: { status: ListingStatus.RESERVEE },
      });
    });

    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { saleEscrow: true },
    });
    if (p?.saleEscrow) {
      await this.notifications.push(p.saleEscrow.acheteurId, 'VENTE_ARRHES_SECURISEES', {
        saleEscrowId: p.saleEscrow.id,
      });
      await this.notifications.push(p.saleEscrow.vendeurId, 'VENTE_ARRHES_SECURISEES', {
        saleEscrowId: p.saleEscrow.id,
      });
    }
  }

  async onArrhesFailed(paymentId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment?.saleEscrowId || payment.status !== 'EN_ATTENTE') return;
      const sale = await this.lockRow(tx, payment.saleEscrowId);
      await tx.payment.update({
        where: { id: paymentId },
        data: { status: 'ECHOUE', failureReason: reason },
      });
      if (sale.state === SaleEscrowState.ARRHES_EN_ATTENTE) {
        await this.applyTransition(tx, sale, SaleEscrowState.INITIEE, {
          evenement: SaleEscrowEvenement.ARRHES_ECHOUEES,
        });
      }
    });
  }

  async onPayoutConfirmed(paymentId: string, kind: 'payout' | 'refund'): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { saleEscrow: true },
    });
    if (!payment?.saleEscrow || payment.status !== 'EN_ATTENTE') return;

    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: kind === 'refund' ? 'REMBOURSE' : 'CONFIRME', settledAt: new Date() },
    });

    await this.prisma.$transaction(async (tx) => {
      const sale = await this.lockRow(tx, payment.saleEscrow!.id);
      if (
        sale.state !== SaleEscrowState.FONDS_LIBERES &&
        sale.state !== SaleEscrowState.ANNULEE_REMBOURSEMENT
      ) {
        return;
      }
      await this.applyTransition(tx, sale, SaleEscrowState.CLOTUREE, {
        evenement: SaleEscrowEvenement.CLOTURE,
      });
      await tx.saleEscrowTransaction.update({
        where: { id: sale.id },
        data: { clotureeAt: new Date() },
      });
      await tx.listing.update({
        where: { id: sale.listingId },
        data: { status: kind === 'refund' ? ListingStatus.PUBLIEE : ListingStatus.LOUEE },
      });
    });

    await this.notifications.push(
      payment.saleEscrow.acheteurId,
      kind === 'refund' ? 'VENTE_REMBOURSEE' : 'VENTE_CLOTUREE',
      { saleEscrowId: payment.saleEscrow.id },
    );
    await this.notifications.push(payment.saleEscrow.vendeurId, 'VENTE_CLOTUREE', {
      saleEscrowId: payment.saleEscrow.id,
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
      action: 'VENTE_VERSEMENT_ECHEC',
      entityType: 'Payment',
      entityId: paymentId,
      metadata: {
        purpose: payment.purpose,
        montant: payment.amount,
        saleEscrowId: payment.saleEscrowId,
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
   * Versement créé `ECHOUE` d'emblée faute de compte Mobile Money pour le
   * vendeur (`donneesVersement`). On trace et on alerte l'équipe.
   */
  private async signalerVersementSansCompteMM(args: {
    paymentId: string;
    montant: number;
    saleEscrowId: string;
  }): Promise<void> {
    await this.audit.record({
      action: 'VENTE_VERSEMENT_SANS_COMPTE_MM',
      entityType: 'Payment',
      entityId: args.paymentId,
      metadata: {
        purpose: 'LIBERATION_VENDEUR',
        montant: args.montant,
        saleEscrowId: args.saleEscrowId,
      },
    });
    await this.notifyAdmins('ADMIN_VERSEMENT_ECHEC', {
      paymentId: args.paymentId,
      purpose: 'LIBERATION_VENDEUR',
      montant: args.montant,
      motif: MOTIF_VERSEMENT_SANS_COMPTE_MM,
    });
    this.logger.error(
      `Versement ${args.paymentId} (vente ${args.saleEscrowId}) sans coordonnées Mobile Money — à régulariser`,
    );
  }

  private async notifyAdmins(template: string, payload: Prisma.InputJsonValue): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    });
    await Promise.all(admins.map((a) => this.notifications.push(a.id, template, payload)));
  }

  // ── Étapes notariales ────────────────────────────────────────────────────

  async enregistrerCompromis(
    userId: string,
    role: UserRole,
    input: EnregistrerCompromisInput,
    ctx: Ctx,
  ): Promise<SaleEscrowView> {
    const sale = await this.prisma.saleEscrowTransaction.findUnique({
      where: { id: input.saleEscrowId },
    });
    if (!sale) throw new NotFoundException('Séquestre introuvable');
    if (userId !== sale.vendeurId && role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Seul le vendeur ou un administrateur peut enregistrer le compromis',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, sale.id);
      await this.applyTransition(tx, locked, SaleEscrowState.COMPROMIS_SIGNE, {
        evenement: SaleEscrowEvenement.COMPROMIS_ENREGISTRE,
        actorId: userId,
        payload: { reference: input.reference },
      });
      await tx.saleEscrowTransaction.update({
        where: { id: sale.id },
        data: { compromisSigneAt: new Date(), compromisReference: input.reference ?? null },
      });
    });
    await this.audit.record({
      actorId: userId,
      action: 'VENTE_COMPROMIS_ENREGISTRE',
      entityType: 'SaleEscrowTransaction',
      entityId: sale.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    await this.notifications.push(sale.acheteurId, 'VENTE_COMPROMIS_SIGNE', {
      saleEscrowId: sale.id,
    });
    return this.view(userId, sale.id);
  }

  /** Constatation admin de l'acte notarié → libération du net au vendeur. */
  async marquerActeNotarie(
    adminId: string,
    input: MarquerActeNotarieInput,
    ctx: Ctx,
  ): Promise<SaleEscrowView> {
    const sale = await this.prisma.saleEscrowTransaction.findUnique({
      where: { id: input.saleEscrowId },
      include: {
        vendeur: { include: { mobileMoneyAccounts: { take: 1, orderBy: { verifiedAt: 'desc' } } } },
      },
    });
    if (!sale) throw new NotFoundException('Séquestre introuvable');
    if (sale.state !== SaleEscrowState.COMPROMIS_SIGNE) {
      throw new ConflictException(`L’acte ne peut être constaté depuis l’état ${sale.state}`);
    }

    const b = this.breakdown(sale.prixVente);
    const mmRow = sale.vendeur.mobileMoneyAccounts[0] ?? null;
    const mm = mmRow ? { operator: mmRow.operator, phone: mmRow.phone } : null;
    const payoutId = randomUUID();
    const init = mm
      ? await this.provider.initiate({
          amount: b.netVendeurSurArrhes,
          currency: sale.currency,
          operator: mm.operator,
          phone: mm.phone,
          reference: payoutId,
          purpose: 'LIBERATION_VENDEUR',
          payout: true,
        })
      : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, sale.id);
      if (locked.state !== SaleEscrowState.COMPROMIS_SIGNE) {
        throw new ConflictException('Séquestre déjà avancé');
      }
      await this.applyTransition(tx, locked, SaleEscrowState.ACTE_NOTARIE, {
        evenement: SaleEscrowEvenement.ACTE_CONSTATE,
        actorId: adminId,
        payload: { notaireNom: input.notaireNom, reference: input.reference },
      });
      await this.ledger.postEntries(tx, {
        idempotencyKey: `sale-release:${sale.id}`,
        saleEscrowId: sale.id,
        entries: [
          ...transfert(
            LedgerAccount.SEQUESTRE,
            LedgerAccount.VENDEUR,
            b.netVendeurSurArrhes,
            'net vendeur sur arrhes',
          ),
          ...transfert(
            LedgerAccount.SEQUESTRE,
            LedgerAccount.COMMISSION_MONBAIL,
            b.commissionNette,
            'commission vente monbail',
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
            'frais de dossier vente',
          ),
        ].filter((e) => e.amountXof > 0),
      });
      await this.applyTransition(
        tx,
        { id: sale.id, state: SaleEscrowState.ACTE_NOTARIE },
        SaleEscrowState.FONDS_LIBERES,
        { evenement: SaleEscrowEvenement.SOLDE_LIBERE, actorId: adminId },
      );
      await tx.saleEscrowTransaction.update({
        where: { id: sale.id },
        data: {
          acteNotarieAt: new Date(),
          fondsLiberesAt: new Date(),
          notaireNom: input.notaireNom,
          notaireContact: input.notaireContact ?? null,
          acteReference: input.reference ?? null,
        },
      });
      await tx.guaranteeFundEntry.create({
        data: {
          type: 'PRELEVEMENT_COMMISSION',
          montant: b.fondsGarantie,
          motif: `vente ${sale.id}`,
        },
      });
      await tx.payment.create({
        data: donneesVersement({
          id: payoutId,
          purpose: 'LIBERATION_VENDEUR',
          provider: this.provider.name,
          idempotencyKey: `sale-payout:${sale.id}`,
          amount: b.netVendeurSurArrhes,
          currency: sale.currency,
          providerRef: init.providerRef,
          beneficiaire: mm,
          cible: { saleEscrowId: sale.id },
        }),
      });
    });

    await this.audit.record({
      actorId: adminId,
      action: 'VENTE_ACTE_NOTARIE',
      entityType: 'SaleEscrowTransaction',
      entityId: sale.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { notaire: input.notaireNom },
    });
    await this.notifications.push(sale.vendeurId, 'VENTE_FONDS_LIBERES', { saleEscrowId: sale.id });
    await this.notifications.push(sale.acheteurId, 'VENTE_ACTE_NOTARIE', { saleEscrowId: sale.id });
    await this.receipts
      .emit({
        userId: sale.vendeurId,
        type: ReceiptType.COMMISSION_SEQUESTRE_VENTE,
        montantTTC: b.commission + b.fraisService,
        escrowId: sale.id,
        lignes: [
          { libelle: 'Commission de séquestre (vente)', montantHT: b.commission },
          { libelle: 'Frais de service', montantHT: b.fraisService },
        ],
      })
      .catch((e) => this.logger.warn(`Reçu commission vente non émis : ${(e as Error).message}`));
    if (!mm) {
      await this.signalerVersementSansCompteMM({
        paymentId: payoutId,
        montant: b.netVendeurSurArrhes,
        saleEscrowId: sale.id,
      });
    }
    return this.view(adminId, sale.id, true);
  }

  async annuler(
    userId: string,
    role: UserRole,
    input: AnnulerVenteInput,
    ctx: Ctx,
  ): Promise<SaleEscrowView> {
    const sale = await this.prisma.saleEscrowTransaction.findUnique({
      where: { id: input.saleEscrowId },
    });
    if (!sale) throw new NotFoundException('Séquestre introuvable');
    const partie =
      userId === sale.acheteurId || userId === sale.vendeurId || role === UserRole.ADMIN;
    if (!partie) throw new ForbiddenException('Vous n’êtes pas partie à ce séquestre');
    const annulables: SaleEscrowState[] = [
      SaleEscrowState.ARRHES_EN_ATTENTE,
      SaleEscrowState.ARRHES_SECURISEES,
      SaleEscrowState.COMPROMIS_SIGNE,
    ];
    if (!annulables.includes(sale.state)) {
      throw new ConflictException(`Annulation impossible depuis l’état ${sale.state}`);
    }

    const arrhesSecurisees = sale.state !== SaleEscrowState.ARRHES_EN_ATTENTE;
    const total = sale.arrhes + sale.fraisService;
    const deposit = arrhesSecurisees
      ? await this.prisma.payment.findFirst({
          where: { saleEscrowId: sale.id, purpose: 'DEPOT_ARRHES', status: 'CONFIRME' },
          orderBy: { settledAt: 'desc' },
        })
      : null;
    const refundId = randomUUID();
    const init =
      deposit?.operator && deposit.payerPhone
        ? await this.provider.initiate({
            amount: total,
            currency: sale.currency,
            operator: deposit.operator,
            phone: deposit.payerPhone,
            reference: refundId,
            purpose: 'REMBOURSEMENT',
            payout: true,
          })
        : { providerRef: '' };

    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockRow(tx, sale.id);
      await this.applyTransition(tx, locked, SaleEscrowState.ANNULEE_REMBOURSEMENT, {
        evenement: SaleEscrowEvenement.VENTE_ANNULEE,
        actorId: userId,
        payload: { motif: input.motif },
      });
      await tx.saleEscrowTransaction.update({
        where: { id: sale.id },
        data: { annulationMotif: input.motif },
      });
      if (arrhesSecurisees) {
        await this.ledger.postEntries(tx, {
          idempotencyKey: `sale-refund:${sale.id}`,
          saleEscrowId: sale.id,
          entries: transfert(
            LedgerAccount.SEQUESTRE,
            LedgerAccount.ACHETEUR,
            total,
            'remboursement acheteur (vente annulée)',
          ),
        });
        await tx.payment.create({
          data: {
            id: refundId,
            saleEscrowId: sale.id,
            purpose: 'REMBOURSEMENT',
            provider: this.provider.name,
            providerRef: init.providerRef,
            idempotencyKey: `sale-refund-payout:${sale.id}`,
            operator: deposit?.operator ?? null,
            payerPhone: deposit?.payerPhone ?? null,
            amount: total,
            currency: sale.currency,
            status: 'EN_ATTENTE',
          },
        });
      } else {
        // Arrhes jamais sécurisées : rien à rembourser, on clôture directement.
        await this.applyTransition(
          tx,
          { id: sale.id, state: SaleEscrowState.ANNULEE_REMBOURSEMENT },
          SaleEscrowState.CLOTUREE,
          { evenement: SaleEscrowEvenement.CLOTURE },
        );
        await tx.saleEscrowTransaction.update({
          where: { id: sale.id },
          data: { clotureeAt: new Date() },
        });
        await tx.listing.update({
          where: { id: sale.listingId },
          data: { status: ListingStatus.PUBLIEE },
        });
      }
    });

    await this.audit.record({
      actorId: userId,
      action: 'VENTE_ANNULEE',
      entityType: 'SaleEscrowTransaction',
      entityId: sale.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif: input.motif },
    });
    const autre = userId === sale.acheteurId ? sale.vendeurId : sale.acheteurId;
    await this.notifications.push(autre, 'VENTE_ANNULEE', { saleEscrowId: sale.id });
    return this.view(userId, sale.id, role === UserRole.ADMIN);
  }

  // ── Lecture ──────────────────────────────────────────────────────────────

  async listMine(userId: string): Promise<SaleEscrowView[]> {
    const rows = await this.prisma.saleEscrowTransaction.findMany({
      where: { OR: [{ acheteurId: userId }, { vendeurId: userId }] },
      orderBy: { createdAt: 'desc' },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    return rows.map((r) => this.toView(userId, r, false));
  }

  async adminList(state?: SaleEscrowState): Promise<SaleEscrowView[]> {
    const rows = await this.prisma.saleEscrowTransaction.findMany({
      where: state ? { state } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    return rows.map((r) => this.toView(r.vendeurId, r, true));
  }

  async view(userId: string, id: string, adminBypass = false): Promise<SaleEscrowView> {
    const r = await this.prisma.saleEscrowTransaction.findUnique({
      where: { id },
      include: { payments: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!r) throw new NotFoundException('Séquestre introuvable');
    if (!adminBypass && r.acheteurId !== userId && r.vendeurId !== userId) {
      throw new ForbiddenException('Séquestre d’un autre utilisateur');
    }
    return this.toView(userId, r, adminBypass);
  }

  // ── Internes ─────────────────────────────────────────────────────────────

  private breakdown(prixVente: number): ReturnType<typeof calculerSequestreVente> {
    return calculerSequestreVente({
      prixVente,
      tauxArrhes: this.config.get('SALE_ARRHES_RATE'),
      tauxCommission: this.config.get('SALE_ESCROW_COMMISSION_RATE'),
      fraisServiceFixe: this.config.get('SALE_SERVICE_FEE'),
      tauxFondsGarantie: this.config.get('GUARANTEE_FUND_RATE'),
    });
  }

  private async lockRow(tx: Prisma.TransactionClient, id: string): Promise<SaleEscrowTransaction> {
    await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM "public"."SaleEscrowTransaction" WHERE id = ${id}::uuid FOR UPDATE`,
    );
    const row = await tx.saleEscrowTransaction.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Séquestre introuvable');
    return row;
  }

  private async applyTransition(
    tx: Prisma.TransactionClient,
    sale: { id: string; state: SaleEscrowState },
    to: SaleEscrowState,
    evt: { evenement: string; actorId?: string; payload?: Prisma.InputJsonValue },
  ): Promise<void> {
    try {
      appliquerTransitionVente(sale.state, to);
    } catch (e) {
      if (e instanceof TransitionVenteInvalide) {
        throw new ConflictException(`Transition de vente impossible : ${sale.state} → ${to}`);
      }
      throw e;
    }
    await tx.saleEscrowTransaction.update({ where: { id: sale.id }, data: { state: to } });
    await tx.saleEscrowEvent.create({
      data: {
        saleEscrowId: sale.id,
        fromState: sale.state,
        toState: to,
        evenement: evt.evenement,
        actorId: evt.actorId ?? null,
        payload: evt.payload,
      },
    });
  }

  private toView(
    userId: string,
    r: Prisma.SaleEscrowTransactionGetPayload<{ include: { payments: true; events: true } }>,
    adminBypass: boolean,
  ): SaleEscrowView {
    return {
      id: r.id,
      listingId: r.listingId,
      role:
        r.vendeurId === userId && !adminBypass
          ? 'VENDEUR'
          : r.acheteurId === userId
            ? 'ACHETEUR'
            : 'VENDEUR',
      state: r.state as SaleEscrowState,
      prixVente: r.prixVente,
      arrhes: r.arrhes,
      fraisService: r.fraisService,
      commission: r.commission,
      totalADeposer: r.arrhes + r.fraisService,
      soldeChezNotaire: r.soldeChezNotaire,
      notaireNom: r.notaireNom,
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
