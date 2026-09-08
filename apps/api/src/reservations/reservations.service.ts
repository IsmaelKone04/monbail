import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CancellationPolicy,
  ReservationStatus,
  ShortStayEscrowState,
  TransactionType,
  calculerEscrowSejour,
  calculerSejour,
  joursAvantArrivee,
  nuitsEntre,
  politiqueRemboursement,
  sejoursSeChevauchent,
  type AvailabilityBlock,
  type AvailabilityBlockInput,
  type CreateReservationInput,
  type DevisSejourInput,
  type DevisSejourView,
  type ListingAvailability,
  type ReservationDecisionInput,
  type ReservationDetail,
  type ReservationSummary,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { AppConfigService } from '../config/config.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ShortStayEscrowService } from '../payments/short-stay-escrow.service.js';

type Ctx = { ip: string | null; userAgent: string | null };

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly stayEscrow: ShortStayEscrowService,
  ) {}

  // ── Disponibilité (calendrier) ───────────────────────────────────────────

  async availability(listingId: string): Promise<ListingAvailability> {
    const listing = await this.courteDureeListingOrThrow(listingId);
    const aujourdhui = this.jourUTC(new Date());
    const blocks = await this.prisma.listingAvailabilityBlock.findMany({
      where: { listingId, dateFin: { gte: new Date(aujourdhui) } },
      orderBy: { dateDebut: 'asc' },
    });
    return {
      listingId,
      sejourMinNuits: listing.sejourMinNuits ?? 1,
      sejourMaxNuits: listing.sejourMaxNuits ?? null,
      blocks: blocks.map((b) => this.toBlock(b)),
    };
  }

  async blockDates(
    userId: string,
    listingId: string,
    input: AvailabilityBlockInput,
    ctx: Ctx,
  ): Promise<AvailabilityBlock> {
    const listing = await this.courteDureeListingOrThrow(listingId);
    if (listing.ownerId !== userId) throw new ForbiddenException('Cette annonce ne vous appartient pas');

    const debut = this.parseDate(input.dateDebut);
    const fin = this.parseDate(input.dateFin);
    if (this.jourUTC(fin) <= this.jourUTC(debut)) {
      throw new BadRequestException('La date de fin doit être postérieure à la date de début');
    }

    const conflit = await this.chevauchementBloc(listingId, input.dateDebut, input.dateFin, null);
    if (conflit) {
      throw new ConflictException(
        conflit.origine === 'RESERVATION'
          ? 'Une réservation confirmée occupe déjà cette période.'
          : 'Cette période chevauche un blocage existant.',
      );
    }

    const created = await this.prisma.listingAvailabilityBlock.create({
      data: {
        listingId,
        dateDebut: debut,
        dateFin: fin,
        origine: 'MANUEL',
        motif: input.motif ?? null,
      },
    });
    await this.audit.record({
      actorId: userId,
      action: 'AVAILABILITY_BLOCK_ADDED',
      entityType: 'Listing',
      entityId: listingId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { dateDebut: input.dateDebut, dateFin: input.dateFin },
    });
    return this.toBlock(created);
  }

  async unblock(userId: string, listingId: string, blockId: string, ctx: Ctx): Promise<{ ok: true }> {
    const listing = await this.courteDureeListingOrThrow(listingId);
    if (listing.ownerId !== userId) throw new ForbiddenException('Cette annonce ne vous appartient pas');
    const block = await this.prisma.listingAvailabilityBlock.findUnique({ where: { id: blockId } });
    if (!block || block.listingId !== listingId) throw new NotFoundException('Blocage introuvable');
    if (block.origine !== 'MANUEL') {
      throw new ConflictException('Un blocage issu d’une réservation ne se retire pas manuellement.');
    }
    await this.prisma.listingAvailabilityBlock.delete({ where: { id: blockId } });
    await this.audit.record({
      actorId: userId,
      action: 'AVAILABILITY_BLOCK_REMOVED',
      entityType: 'Listing',
      entityId: listingId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { blockId },
    });
    return { ok: true };
  }

  // ── Devis ────────────────────────────────────────────────────────────────

  async devis(input: DevisSejourInput): Promise<DevisSejourView> {
    const listing = await this.courteDureeListingOrThrow(input.listingId);
    const nbNuits = nuitsEntre(input.dateArrivee, input.dateDepart);
    if (nbNuits < 1) throw new BadRequestException('Le séjour doit compter au moins une nuit');

    const devis = calculerSejour(
      {
        tarifJournee: listing.tarifJournee ?? 0,
        tarifDemiJournee: listing.tarifDemiJournee,
        sejourProlongeSeuilNuits: listing.sejourProlongeSeuilNuits,
        sejourProlongeRemisePct: listing.sejourProlongeRemisePct,
      },
      { nbNuits },
    );
    const b = calculerEscrowSejour({
      montantSejour: devis.total,
      tauxCommission: this.config.get('SHORT_STAY_COMMISSION_RATE'),
      fraisServiceFixe: this.config.get('SHORT_STAY_SERVICE_FEE'),
      tauxFondsGarantie: this.config.get('GUARANTEE_FUND_RATE'),
    });
    const conflit = await this.chevauchementBloc(
      input.listingId,
      input.dateArrivee,
      input.dateDepart,
      null,
    );
    const bornesOk =
      nbNuits >= (listing.sejourMinNuits ?? 1) &&
      (listing.sejourMaxNuits == null || nbNuits <= listing.sejourMaxNuits);

    return {
      nbNuits: devis.nbNuits,
      tarifJournee: listing.tarifJournee ?? 0,
      sousTotal: devis.sousTotal,
      remiseSejourProlonge: devis.remiseSejourProlonge,
      montantSejour: devis.total,
      fraisService: b.fraisService,
      totalADeposer: b.totalADeposer,
      disponible: !conflit && bornesOk && this.jourUTC(this.parseDate(input.dateArrivee)) >= this.jourUTC(new Date()),
    };
  }

  // ── Réservation ──────────────────────────────────────────────────────────

  async create(userId: string, input: CreateReservationInput, ctx: Ctx): Promise<ReservationDetail> {
    const listing = await this.courteDureeListingOrThrow(input.listingId);
    if (listing.status !== 'PUBLIEE') {
      throw new ConflictException('Cette annonce n’est pas disponible à la réservation');
    }
    if (listing.ownerId === userId) {
      throw new ForbiddenException('Vous ne pouvez pas réserver votre propre annonce');
    }

    const nbNuits = nuitsEntre(input.dateArrivee, input.dateDepart);
    if (nbNuits < 1) throw new BadRequestException('Le séjour doit compter au moins une nuit');
    if (this.jourUTC(this.parseDate(input.dateArrivee)) < this.jourUTC(new Date())) {
      throw new BadRequestException('La date d’arrivée est déjà passée');
    }
    if (nbNuits < (listing.sejourMinNuits ?? 1)) {
      throw new BadRequestException(`Séjour minimum : ${listing.sejourMinNuits ?? 1} nuit(s)`);
    }
    if (listing.sejourMaxNuits != null && nbNuits > listing.sejourMaxNuits) {
      throw new BadRequestException(`Séjour maximum : ${listing.sejourMaxNuits} nuit(s)`);
    }
    if (input.nbVoyageurs > (listing.capaciteVoyageurs ?? 1)) {
      throw new BadRequestException(`Ce logement accueille ${listing.capaciteVoyageurs ?? 1} voyageur(s) maximum`);
    }

    const conflit = await this.chevauchementBloc(
      input.listingId,
      input.dateArrivee,
      input.dateDepart,
      null,
    );
    if (conflit) throw new ConflictException('Ces dates ne sont plus disponibles');

    const demandeExistante = await this.prisma.reservation.findFirst({
      where: {
        listingId: input.listingId,
        voyageurId: userId,
        status: { in: [ReservationStatus.DEMANDE, ReservationStatus.ACCEPTEE] },
      },
      select: { id: true },
    });
    if (demandeExistante) {
      throw new ConflictException('Vous avez déjà une demande en cours pour cette annonce');
    }

    const devis = calculerSejour(
      {
        tarifJournee: listing.tarifJournee ?? 0,
        tarifDemiJournee: listing.tarifDemiJournee,
        sejourProlongeSeuilNuits: listing.sejourProlongeSeuilNuits,
        sejourProlongeRemisePct: listing.sejourProlongeRemisePct,
      },
      { nbNuits },
    );

    const reservation = await this.prisma.$transaction(async (tx) => {
      const conversation = await tx.conversation.upsert({
        where: { listingId_locataireId: { listingId: input.listingId, locataireId: userId } },
        create: {
          listingId: input.listingId,
          locataireId: userId,
          proprietaireId: listing.ownerId,
        },
        update: {},
      });
      return tx.reservation.create({
        data: {
          listingId: input.listingId,
          voyageurId: userId,
          hoteId: listing.ownerId,
          conversationId: conversation.id,
          status: ReservationStatus.DEMANDE,
          dateArrivee: this.parseDate(input.dateArrivee),
          dateDepart: this.parseDate(input.dateDepart),
          nbNuits,
          nbVoyageurs: input.nbVoyageurs,
          montantSejour: devis.total,
          tarifJourneeApplique: listing.tarifJournee ?? 0,
          remiseSejourProlonge: devis.remiseSejourProlonge,
          politiqueAnnulation: listing.politiqueAnnulation ?? CancellationPolicy.MODEREE,
          heureArriveeDebut: listing.heureArriveeDebut ?? '14:00',
          heureArriveeFin: listing.heureArriveeFin ?? '21:00',
          heureDepart: listing.heureDepart ?? '11:00',
          animauxAutorises: listing.animauxAutorises ?? false,
          fumeurAutorise: listing.fumeurAutorise ?? false,
          mineursAutorises: listing.mineursAutorises ?? true,
          fetesAutorisees: listing.fetesAutorisees ?? false,
          reglesComplementaires: listing.reglesComplementaires ?? null,
          message: input.message ?? null,
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'RESERVATION_DEMANDEE',
      entityType: 'Reservation',
      entityId: reservation.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { listingId: input.listingId, nbNuits, montantSejour: devis.total },
    });
    await this.notifications.push(listing.ownerId, 'STAY_DEMANDE_RECUE', { reservationId: reservation.id });
    return this.detail(userId, reservation.id);
  }

  /** L'hôte accepte ou refuse une demande. */
  async decider(
    userId: string,
    input: ReservationDecisionInput,
    ctx: Ctx,
  ): Promise<ReservationDetail> {
    const ttlH = this.config.get('RESERVATION_PAYMENT_TTL_HOURS');
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: input.reservationId },
      include: { listing: { select: { id: true, ownerId: true } } },
    });
    if (!reservation) throw new NotFoundException('Réservation introuvable');
    if (reservation.hoteId !== userId) throw new ForbiddenException('Réservation d’un autre hôte');
    if (reservation.status !== ReservationStatus.DEMANDE) {
      throw new ConflictException('Cette demande a déjà été traitée');
    }

    if (input.decision === 'REFUSER') {
      const updated = await this.prisma.reservation.update({
        where: { id: reservation.id },
        data: {
          status: ReservationStatus.REFUSEE,
          motifDecision: input.motif ?? null,
          decideeLe: new Date(),
        },
      });
      await this.audit.record({
        actorId: userId,
        action: 'RESERVATION_REFUSEE',
        entityType: 'Reservation',
        entityId: reservation.id,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      await this.notifications.push(reservation.voyageurId, 'STAY_DEMANDE_REFUSEE', {
        reservationId: updated.id,
      });
      return this.detail(userId, updated.id);
    }

    // ACCEPTER — sérialise les acceptations concurrentes sur l'annonce (verrou de
    // ligne), revalide l'absence de chevauchement, bloque le calendrier, et crée
    // le séquestre en attente de paiement.
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`SELECT id FROM "public"."Listing" WHERE id = ${reservation.listingId}::uuid FOR UPDATE`,
      );
      const frais = await tx.reservation.findUnique({
        where: { id: reservation.id },
        select: { status: true },
      });
      if (frais?.status !== ReservationStatus.DEMANDE) {
        throw new ConflictException('Cette demande a déjà été traitée');
      }
      const conflit = await this.chevauchementBlocTx(
        tx,
        reservation.listingId,
        reservation.dateArrivee,
        reservation.dateDepart,
      );
      if (conflit) {
        throw new ConflictException(
          'Ces dates viennent d’être réservées — vous ne pouvez plus accepter cette demande.',
        );
      }
      await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: ReservationStatus.ACCEPTEE,
          decideeLe: new Date(),
          paiementEcheanceLe: new Date(Date.now() + ttlH * 3_600_000),
        },
      });
      await tx.listingAvailabilityBlock.create({
        data: {
          listingId: reservation.listingId,
          reservationId: reservation.id,
          dateDebut: reservation.dateArrivee,
          dateFin: reservation.dateDepart,
          origine: 'RESERVATION',
        },
      });
      await this.stayEscrow.creerPourReservation(tx, {
        id: reservation.id,
        voyageurId: reservation.voyageurId,
        hoteId: reservation.hoteId,
        montantSejour: reservation.montantSejour,
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'RESERVATION_ACCEPTEE',
      entityType: 'Reservation',
      entityId: reservation.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    await this.notifications.push(reservation.voyageurId, 'STAY_DEMANDE_ACCEPTEE', {
      reservationId: reservation.id,
    });
    return this.detail(userId, reservation.id);
  }

  // ── Lecture ──────────────────────────────────────────────────────────────

  async mine(userId: string): Promise<ReservationSummary[]> {
    const rows = await this.prisma.reservation.findMany({
      where: { OR: [{ voyageurId: userId }, { hoteId: userId }] },
      orderBy: { createdAt: 'desc' },
      include: { listing: { select: { titre: true } } },
    });
    return rows.map((r) => this.toSummary(userId, r));
  }

  async detail(userId: string, id: string): Promise<ReservationDetail> {
    const r = await this.prisma.reservation.findUnique({
      where: { id },
      include: {
        listing: { select: { titre: true } },
        escrow: true,
      },
    });
    if (!r) throw new NotFoundException('Réservation introuvable');
    if (r.voyageurId !== userId && r.hoteId !== userId) {
      throw new ForbiddenException('Réservation d’un autre utilisateur');
    }

    const isVoyageur = r.voyageurId === userId;
    let apercuAnnulation: ReservationDetail['apercuAnnulation'] = null;
    if (
      isVoyageur &&
      r.escrow &&
      r.escrow.state === ShortStayEscrowState.FONDS_SECURISES
    ) {
      const jours = joursAvantArrivee(this.dateISO(r.dateArrivee));
      const rep = politiqueRemboursement(r.politiqueAnnulation, jours, {
        montantSejour: r.escrow.montantSejour,
        fraisService: r.escrow.fraisService,
        tauxCommission: this.config.get('SHORT_STAY_COMMISSION_RATE'),
      });
      apercuAnnulation = {
        remboursePct: rep.remboursePct,
        remboursementVoyageur: rep.remboursementVoyageur,
      };
    }

    return {
      ...this.toSummary(userId, r),
      politiqueAnnulation: r.politiqueAnnulation,
      message: r.message,
      motifDecision: r.motifDecision,
      heureArriveeDebut: r.heureArriveeDebut,
      heureArriveeFin: r.heureArriveeFin,
      heureDepart: r.heureDepart,
      reglementInterieur: {
        animauxAutorises: r.animauxAutorises,
        fumeurAutorise: r.fumeurAutorise,
        mineursAutorises: r.mineursAutorises,
        fetesAutorisees: r.fetesAutorisees,
        reglesComplementaires: r.reglesComplementaires,
      },
      apercuAnnulation,
      sequestre: r.escrow ? await this.stayEscrow.line(r.escrow.id) : null,
      paiementEcheanceLe: r.paiementEcheanceLe?.toISOString() ?? null,
    };
  }

  // ── Actions déléguées au séquestre ───────────────────────────────────────

  async fund(userId: string, input: Parameters<ShortStayEscrowService['fund']>[1], ctx: Ctx) {
    return this.stayEscrow.fund(userId, input, ctx);
  }

  async confirmerArrivee(userId: string, reservationId: string, ctx: Ctx): Promise<ReservationDetail> {
    await this.stayEscrow.confirmerArrivee(userId, reservationId, ctx);
    return this.detail(userId, reservationId);
  }

  async annuler(
    userId: string,
    reservationId: string,
    motif: string | undefined,
    ctx: Ctx,
  ): Promise<ReservationDetail> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: reservationId },
      select: { voyageurId: true, hoteId: true },
    });
    if (!reservation) throw new NotFoundException('Réservation introuvable');
    if (userId === reservation.voyageurId) {
      await this.stayEscrow.annulerParVoyageur(userId, reservationId, motif, ctx);
    } else if (userId === reservation.hoteId) {
      if (!motif || motif.trim().length < 10) {
        throw new BadRequestException('Un motif d’au moins 10 caractères est requis pour un hôte');
      }
      await this.stayEscrow.annulerParHote(userId, reservationId, motif, ctx);
    } else {
      throw new ForbiddenException('Réservation d’un autre utilisateur');
    }
    return this.detail(userId, reservationId);
  }

  async ouvrirLitige(
    userId: string,
    reservationId: string,
    motif: string,
    ctx: Ctx,
  ): Promise<ReservationDetail> {
    await this.stayEscrow.ouvrirLitige(userId, reservationId, motif, ctx);
    return this.detail(userId, reservationId);
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private async courteDureeListingOrThrow(listingId: string) {
    const listing = await this.prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.transactionType !== TransactionType.COURTE_DUREE) {
      throw new NotFoundException('Annonce de courte durée introuvable');
    }
    return listing;
  }

  private toBlock(b: {
    id: string;
    dateDebut: Date;
    dateFin: Date;
    origine: string;
    motif: string | null;
  }): AvailabilityBlock {
    return {
      id: b.id,
      dateDebut: this.dateISO(b.dateDebut),
      dateFin: this.dateISO(b.dateFin),
      origine: b.origine === 'RESERVATION' ? 'RESERVATION' : 'MANUEL',
      motif: b.motif,
    };
  }

  private toSummary(
    userId: string,
    r: Prisma.ReservationGetPayload<{ include: { listing: { select: { titre: true } } } }>,
  ): ReservationSummary {
    return {
      id: r.id,
      listingId: r.listingId,
      listingTitre: r.listing.titre,
      role: r.voyageurId === userId ? 'VOYAGEUR' : 'HOTE',
      status: r.status as ReservationStatus,
      dateArrivee: this.dateISO(r.dateArrivee),
      dateDepart: this.dateISO(r.dateDepart),
      nbNuits: r.nbNuits,
      nbVoyageurs: r.nbVoyageurs,
      montantSejour: r.montantSejour,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private async chevauchementBloc(
    listingId: string,
    dateArrivee: string,
    dateDepart: string,
    ignorerReservationId: string | null,
  ): Promise<{ origine: string } | null> {
    const blocks = await this.prisma.listingAvailabilityBlock.findMany({
      where: {
        listingId,
        dateFin: { gt: this.parseDate(dateArrivee) },
        dateDebut: { lt: this.parseDate(dateDepart) },
        ...(ignorerReservationId ? { NOT: { reservationId: ignorerReservationId } } : {}),
      },
      select: { origine: true, dateDebut: true, dateFin: true },
    });
    const trouve = blocks.find((b) =>
      sejoursSeChevauchent(
        dateArrivee,
        dateDepart,
        this.dateISO(b.dateDebut),
        this.dateISO(b.dateFin),
      ),
    );
    return trouve ? { origine: trouve.origine } : null;
  }

  private async chevauchementBlocTx(
    tx: Prisma.TransactionClient,
    listingId: string,
    dateArrivee: Date,
    dateDepart: Date,
  ): Promise<boolean> {
    const rows = await tx.listingAvailabilityBlock.findMany({
      where: {
        listingId,
        dateFin: { gt: dateArrivee },
        dateDebut: { lt: dateDepart },
      },
      select: { id: true },
    });
    return rows.length > 0;
  }

  private dateISO(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  private parseDate(iso: string): Date {
    return new Date(`${iso}T00:00:00.000Z`);
  }

  private jourUTC(d: Date): number {
    return Date.parse(`${this.dateISO(d)}T00:00:00.000Z`);
  }
}
