import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  LISTING_GEO_DEDUP_METERS,
  LISTING_PHOTO_MIN,
  LISTING_REPORT_SUSPEND_THRESHOLD,
  ListingStatus,
  RattachementType,
  TransactionType,
  UserRole,
  VerificationLevel,
  boundingBox,
  budgetRange,
  categorieDeType,
  haversineMeters,
  plafondsLegauxApplicables,
  positionnerPrix,
  verifierAvanceCaution,
  type CourteDureeTermsInput,
  type CreateListingInput,
  type Listing,
  type ListingModerationInput,
  type ListingModerationRow,
  type ListingModerationView,
  type ListingPage,
  type ListingReportInput,
  type ListingSummary,
  type MyListing,
  type SearchListingsInput,
} from '@monbail/domain';
import type {
  Listing as PrismaListing,
  ListingPhoto,
  ListingVideo as PrismaListingVideo,
  Prisma,
} from '@prisma/client';
import { AnalyticsService } from '../analytics/analytics.service.js';
import { PrixSuggereService } from '../barometre/prix-suggere.service.js';
import { AuditService } from '../common/audit/audit.service.js';
import { HashingService } from '../common/crypto/hashing.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { UsersService } from '../users/users.service.js';
import { PhotoQueue } from './photo/photo.queue.js';
import { VideoQueue } from './video/video.queue.js';

/** Statuts où le bien n'occupe plus « sa place » : son rattachement redevient libre. */
const RELEASED: ListingStatus[] = [ListingStatus.REJETEE, ListingStatus.LIBEREE];
const EDITABLE: ListingStatus[] = [
  ListingStatus.BROUILLON,
  ListingStatus.EN_MODERATION,
  ListingStatus.REJETEE,
  ListingStatus.SUSPENDUE,
];

type Ctx = { ip: string | null; userAgent: string | null };
type ListingWithPhotos = PrismaListing & {
  photos: ListingPhoto[];
  video?: PrismaListingVideo | null;
};

@Injectable()
export class ListingsService {
  private readonly logger = new Logger(ListingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly hashing: HashingService,
    private readonly users: UsersService,
    private readonly photoQueue: PhotoQueue,
    private readonly videoQueue: VideoQueue,
    private readonly analytics: AnalyticsService,
    private readonly prixSuggere: PrixSuggereService,
  ) {}

  // ── Création / gestion par le propriétaire ─────────────────────────────────

  async create(userId: string, input: CreateListingInput, ctx: Ctx): Promise<MyListing> {
    const isLocation = input.transactionType === TransactionType.LOCATION;
    const isCourteDuree = input.transactionType === TransactionType.COURTE_DUREE;
    const isLocationVente = input.transactionType === TransactionType.LOCATION_VENTE;
    // Les deux natures qui reprennent les colonnes loyer/avance/caution d'un
    // bail classique — location-vente y ajoute prix convenu/part achat/durée.
    const isBailleeAvanceCaution = isLocation || isLocationVente;
    const category = categorieDeType(input.type);
    const cd = input.courteDuree;

    if (
      isBailleeAvanceCaution &&
      plafondsLegauxApplicables(input.transactionType, input.type) &&
      input.loyerMensuel !== undefined
    ) {
      const legal = verifierAvanceCaution({
        loyerMensuel: input.loyerMensuel,
        avance: input.avanceDemandee ?? 0,
        caution: input.cautionDemandee ?? 0,
      });
      if (!legal.conforme) {
        throw new BadRequestException(legal.violations.join(' '));
      }
    }

    for (const key of input.photos) {
      this.storage.assertOwnedKey(key, 'LISTING_PHOTO', userId);
    }
    if (input.video) {
      this.storage.assertOwnedKey(input.video, 'LISTING_VIDEO', userId);
    }

    await this.assertRattachementLibre(input, null);

    const organisationId = await this.resolveAgreedOrganisation(userId);

    // Le baromètre n'ingère que la location et la vente classiques (comme la
    // courte durée déjà) — la location-vente n'y participe pas dans ce jalon,
    // exclusion explicite plutôt qu'un `undefined` accidentel.
    const montantDemande = isLocation
      ? input.loyerMensuel
      : input.transactionType === TransactionType.VENTE
        ? input.prixVente
        : undefined;
    const { prixSuggere, prixSuggereEcart } = await this.capterPrixSuggere(input, montantDemande);

    const listing = await this.prisma.$transaction(async (tx) => {
      const created = await tx.listing.create({
        data: {
          ownerId: userId,
          organisationId,
          prixSuggere,
          prixSuggereEcart,
          titre: input.titre,
          description: input.description,
          transactionType: input.transactionType,
          propertyType: input.type,
          category,
          commune: input.commune,
          quartier: input.quartier,
          adresseDeclaree: input.adresseDeclaree,
          reperes: input.reperes ?? null,
          latitude: input.geo.lat,
          longitude: input.geo.lng,
          surfaceM2: input.surfaceM2,
          nombrePieces: input.nombrePieces ?? null,
          meuble: isCourteDuree ? true : input.meuble,
          loyerMensuel: isBailleeAvanceCaution ? (input.loyerMensuel ?? null) : null,
          avanceDemandee: isBailleeAvanceCaution ? (input.avanceDemandee ?? null) : null,
          cautionDemandee: isBailleeAvanceCaution ? (input.cautionDemandee ?? null) : null,
          prixVente: input.transactionType === TransactionType.VENTE ? (input.prixVente ?? null) : null,
          // Location-vente : prix d'achat convenu, part créditée par échéance, durée de l'option.
          prixConvenu: isLocationVente ? (input.prixConvenu ?? null) : null,
          partAchatPourcentage: isLocationVente ? (input.partAchatPourcentage ?? null) : null,
          dureeOptionMois: isLocationVente ? (input.dureeOptionMois ?? null) : null,
          // Location meublée courte durée : conditions du séjour.
          tarifJournee: cd?.tarifJournee ?? null,
          tarifDemiJournee: cd?.tarifDemiJournee ?? null,
          sejourProlongeSeuilNuits: cd?.sejourProlongeSeuilNuits ?? null,
          sejourProlongeRemisePct: cd?.sejourProlongeRemisePct ?? null,
          sejourMinNuits: cd?.sejourMinNuits ?? null,
          sejourMaxNuits: cd?.sejourMaxNuits ?? null,
          capaciteVoyageurs: cd?.capaciteVoyageurs ?? null,
          heureArriveeDebut: cd?.heureArriveeDebut ?? null,
          heureArriveeFin: cd?.heureArriveeFin ?? null,
          heureDepart: cd?.heureDepart ?? null,
          animauxAutorises: cd?.animauxAutorises ?? null,
          fumeurAutorise: cd?.fumeurAutorise ?? null,
          mineursAutorises: cd?.mineursAutorises ?? null,
          fetesAutorisees: cd?.fetesAutorisees ?? null,
          reglesComplementaires: cd?.reglesComplementaires ?? null,
          politiqueAnnulation: cd?.politiqueAnnulation ?? null,
          compteurCie: input.compteurCie ?? null,
          compteurSodeci: input.compteurSodeci ?? null,
          referenceFonciere: input.referenceFonciere ?? null,
          zoneNonDesservie: input.zoneNonDesservie,
          indivision: input.indivision,
          status: ListingStatus.EN_MODERATION,
          verificationLevel: VerificationLevel.NON_VERIFIE,
          photos: {
            create: input.photos.map((storageKey, ordre) => ({ storageKey, ordre })),
          },
          video: input.video ? { create: { storageKey: input.video } } : undefined,
        },
        include: { photos: { orderBy: { ordre: 'asc' } }, video: true },
      });
      return created;
    });

    await this.photoQueue.enqueue(listing.photos.map((p) => p.id));
    if (listing.video) {
      await this.videoQueue.enqueue(listing.video.id);
    }

    await this.audit.record({
      actorId: userId,
      action: 'LISTING_CREATED',
      entityType: 'Listing',
      entityId: listing.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: {
        commune: input.commune,
        zoneNonDesservie: input.zoneNonDesservie,
        rattachement: this.rattachementsOf(listing),
      },
    });

    return this.toMyListing(listing);
  }

  async update(
    userId: string,
    id: string,
    input: Prisma.ListingUpdateInput & {
      loyerMensuel?: number;
      avanceDemandee?: number;
      cautionDemandee?: number;
      prixVente?: number;
      prixConvenu?: number;
      partAchatPourcentage?: number;
      dureeOptionMois?: number;
      courteDuree?: CourteDureeTermsInput;
    },
    ctx: Ctx,
  ): Promise<MyListing> {
    const listing = await this.ownedOrThrow(userId, id);
    if (!EDITABLE.includes(listing.status as ListingStatus)) {
      throw new ConflictException('Cette annonce ne peut plus être modifiée dans son état actuel');
    }

    const { courteDuree, ...champs } = input;
    const isLocation = listing.transactionType === TransactionType.LOCATION;
    const isCourteDuree = listing.transactionType === TransactionType.COURTE_DUREE;
    const isLocationVente = listing.transactionType === TransactionType.LOCATION_VENTE;
    const isBailleeAvanceCaution = isLocation || isLocationVente;

    if (
      !isBailleeAvanceCaution &&
      (champs.loyerMensuel !== undefined || champs.avanceDemandee !== undefined || champs.cautionDemandee !== undefined)
    ) {
      throw new BadRequestException('Une annonce de vente ne comporte pas de loyer, d’avance ni de caution.');
    }
    if (listing.transactionType !== TransactionType.VENTE && champs.prixVente !== undefined) {
      throw new BadRequestException('Cette annonce ne comporte pas de prix de vente.');
    }
    if (
      !isLocationVente &&
      (champs.prixConvenu !== undefined ||
        champs.partAchatPourcentage !== undefined ||
        champs.dureeOptionMois !== undefined)
    ) {
      throw new BadRequestException('Cette annonce ne comporte pas de conditions de location-vente.');
    }
    if (courteDuree && !isCourteDuree) {
      throw new BadRequestException(
        'Les conditions de séjour ne concernent que les annonces meublées courte durée.',
      );
    }

    if (isBailleeAvanceCaution && plafondsLegauxApplicables(listing.transactionType as TransactionType, listing.propertyType)) {
      const loyer = champs.loyerMensuel ?? listing.loyerMensuel ?? 0;
      const avance = champs.avanceDemandee ?? listing.avanceDemandee ?? 0;
      const caution = champs.cautionDemandee ?? listing.cautionDemandee ?? 0;
      const legal = verifierAvanceCaution({ loyerMensuel: loyer, avance, caution });
      if (!legal.conforme) throw new BadRequestException(legal.violations.join(' '));
    }

    const data: Prisma.ListingUpdateInput = { ...champs };
    if (courteDuree) {
      Object.assign(data, {
        tarifJournee: courteDuree.tarifJournee,
        tarifDemiJournee: courteDuree.tarifDemiJournee ?? null,
        sejourProlongeSeuilNuits: courteDuree.sejourProlongeSeuilNuits ?? null,
        sejourProlongeRemisePct: courteDuree.sejourProlongeRemisePct ?? null,
        sejourMinNuits: courteDuree.sejourMinNuits,
        sejourMaxNuits: courteDuree.sejourMaxNuits ?? null,
        capaciteVoyageurs: courteDuree.capaciteVoyageurs,
        heureArriveeDebut: courteDuree.heureArriveeDebut,
        heureArriveeFin: courteDuree.heureArriveeFin,
        heureDepart: courteDuree.heureDepart,
        animauxAutorises: courteDuree.animauxAutorises,
        fumeurAutorise: courteDuree.fumeurAutorise,
        mineursAutorises: courteDuree.mineursAutorises,
        fetesAutorisees: courteDuree.fetesAutorisees,
        reglesComplementaires: courteDuree.reglesComplementaires ?? null,
        politiqueAnnulation: courteDuree.politiqueAnnulation,
      });
    }

    const updated = await this.prisma.listing.update({
      where: { id },
      data,
      include: { photos: { orderBy: { ordre: 'asc' } }, video: true },
    });
    await this.audit.record({
      actorId: userId,
      action: 'LISTING_UPDATED',
      entityType: 'Listing',
      entityId: id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { champs: Object.keys(data) },
    });
    return this.toMyListing(updated);
  }

  async resubmit(userId: string, id: string, ctx: Ctx): Promise<MyListing> {
    const listing = await this.ownedOrThrow(userId, id);
    const resubmittable: ListingStatus[] = [
      ListingStatus.BROUILLON,
      ListingStatus.REJETEE,
      ListingStatus.SUSPENDUE,
    ];
    if (!resubmittable.includes(listing.status as ListingStatus)) {
      throw new ConflictException("Cette annonce n'est pas en attente de re-soumission");
    }
    if (listing.photos.length < LISTING_PHOTO_MIN) {
      throw new BadRequestException(`Au moins ${LISTING_PHOTO_MIN} photos sont requises`);
    }
    await this.assertRattachementLibre(
      {
        compteurCie: listing.compteurCie,
        compteurSodeci: listing.compteurSodeci,
        referenceFonciere: listing.referenceFonciere,
        zoneNonDesservie: listing.zoneNonDesservie,
        type: listing.propertyType,
        geo: { lat: listing.latitude ?? 0, lng: listing.longitude ?? 0 },
      },
      id,
    );
    const updated = await this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.EN_MODERATION, moderationMotif: null },
      include: { photos: { orderBy: { ordre: 'asc' } }, video: true },
    });
    await this.audit.record({
      actorId: userId,
      action: 'LISTING_RESUBMITTED',
      entityType: 'Listing',
      entityId: id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return this.toMyListing(updated);
  }

  async withdraw(userId: string, id: string, ctx: Ctx): Promise<MyListing> {
    const listing = await this.ownedOrThrow(userId, id);
    const withdrawable: ListingStatus[] = [
      ListingStatus.EN_MODERATION,
      ListingStatus.PUBLIEE,
      ListingStatus.RESERVEE,
      ListingStatus.SUSPENDUE,
    ];
    if (!withdrawable.includes(listing.status as ListingStatus)) {
      throw new ConflictException('Cette annonce ne peut pas être retirée dans son état actuel');
    }
    const updated = await this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.LIBEREE, releasedAt: new Date() },
      include: { photos: { orderBy: { ordre: 'asc' } }, video: true },
    });
    await this.emitLifecycle(updated, 'RETIREE');
    await this.audit.record({
      actorId: userId,
      action: 'LISTING_WITHDRAWN',
      entityType: 'Listing',
      entityId: id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return this.toMyListing(updated);
  }

  async listMine(userId: string): Promise<MyListing[]> {
    const rows = await this.prisma.listing.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'desc' },
      include: { photos: { orderBy: { ordre: 'asc' } }, video: true },
    });
    return Promise.all(rows.map((r) => this.toMyListing(r)));
  }

  async getMine(userId: string, id: string): Promise<MyListing> {
    return this.toMyListing(await this.ownedOrThrow(userId, id));
  }

  // ── Consultation publique ─────────────────────────────────────────────────

  /**
   * Construit le filtre Prisma des annonces publiées visibles à partir de
   * critères de recherche. `budgetMode` :
   *  - `bande`  : loyer dans la fourchette ± 10 % (recherche classique) ;
   *  - `plafond`: loyer ≤ budget + 10 % (assistant budget, qui reclasse ensuite) ;
   *  - `ignore` : le budget ne filtre pas.
   */
  publicWhere(
    c: Partial<SearchListingsInput>,
    budgetMode: 'bande' | 'plafond' | 'ignore' = 'bande',
  ): Prisma.ListingWhereInput {
    const where: Prisma.ListingWhereInput = { status: ListingStatus.PUBLIEE };
    if (c.transactionType) where.transactionType = c.transactionType;
    if (c.categorie) where.category = c.categorie;
    if (c.commune) where.commune = c.commune;
    if (c.quartier) where.quartier = { contains: c.quartier, mode: 'insensitive' };
    if (c.type) where.propertyType = c.type;
    if (c.meuble !== undefined) where.meuble = c.meuble;
    if (c.nombrePiecesMin) where.nombrePieces = { gte: c.nombrePiecesMin };
    if (c.surfaceMin) where.surfaceM2 = { gte: c.surfaceMin };
    if (c.budget && budgetMode !== 'ignore') {
      const { min, max } = budgetRange(c.budget);
      where.loyerMensuel = budgetMode === 'plafond' ? { lte: max } : { gte: min, lte: max };
    }
    if (c.prixMin || c.prixMax) {
      where.prixVente = {
        ...(c.prixMin ? { gte: c.prixMin } : {}),
        ...(c.prixMax ? { lte: c.prixMax } : {}),
      };
    }
    return where;
  }

  /** Résumés d'annonces publiées correspondant aux critères (sans pagination). */
  async publicSummaries(
    where: Prisma.ListingWhereInput,
    opts: { take?: number; orderBy?: Prisma.ListingOrderByWithRelationInput } = {},
  ): Promise<ListingSummary[]> {
    const rows = await this.prisma.listing.findMany({
      where,
      orderBy: opts.orderBy ?? { publishedAt: 'desc' },
      take: opts.take,
      include: { photos: { orderBy: { ordre: 'asc' }, take: 1 }, video: true },
    });
    return rows.map((r) => this.toSummary(r));
  }

  async search(input: SearchListingsInput, ctx?: Ctx): Promise<ListingPage> {
    const where = this.publicWhere(input, 'bande');

    // COURTE_DUREE (tarifJournee) et LOCATION_VENTE (loyerMensuel, comme la
    // location classique) n'ont pas leur propre branche ici : le premier n'a pas
    // de tri prix dédié aujourd'hui, le second trie naturellement sur le même
    // champ que la location.
    const champPrix: 'prixVente' | 'loyerMensuel' =
      input.transactionType === TransactionType.VENTE ? 'prixVente' : 'loyerMensuel';
    const triSecondaire: Prisma.ListingOrderByWithRelationInput =
      input.tri === 'PRIX_ASC'
        ? { [champPrix]: 'asc' }
        : input.tri === 'PRIX_DESC'
          ? { [champPrix]: 'desc' }
          : { publishedAt: 'desc' };
    // Les annonces mises en avant (M9) remontent en tête. `boostedUntil` est nul
    // dès qu'un boost expire (balayage `BoostService`), donc un boost échu ne
    // fausse pas le classement.
    const orderBy: Prisma.ListingOrderByWithRelationInput[] = [
      { boostedUntil: { sort: 'desc', nulls: 'last' } },
      triSecondaire,
    ];

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.listing.count({ where }),
      this.prisma.listing.findMany({
        where,
        orderBy,
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        include: { photos: { orderBy: { ordre: 'asc' }, take: 1 }, video: true },
      }),
    ]);

    if (ctx) {
      this.analytics.recordSearchEvent(
        {
          criteria: {
            transactionType: input.transactionType ?? null,
            categorie: input.categorie ?? null,
            commune: input.commune ?? null,
            quartier: input.quartier ?? null,
            type: input.type ?? null,
            meuble: input.meuble ?? null,
            nombrePiecesMin: input.nombrePiecesMin ?? null,
            surfaceMin: input.surfaceMin ?? null,
            budget: input.budget ?? null,
            prixMin: input.prixMin ?? null,
            prixMax: input.prixMax ?? null,
            tri: input.tri,
          },
          transactionType: input.transactionType ?? null,
          commune: input.commune ?? null,
          propertyType: input.type ?? null,
          budgetCible: input.budget ?? input.prixMax ?? null,
          resultCount: total,
        },
        ctx,
      );
    }

    return {
      items: rows.map((r) => this.toSummary(r)),
      page: input.page,
      pageSize: input.pageSize,
      total,
    };
  }

  async getPublic(id: string): Promise<Listing> {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: { photos: { orderBy: { ordre: 'asc' } }, video: true },
    });
    const visible: ListingStatus[] = [
      ListingStatus.PUBLIEE,
      ListingStatus.RESERVEE,
      ListingStatus.LOUEE,
    ];
    if (!listing || !visible.includes(listing.status as ListingStatus)) {
      throw new NotFoundException('Annonce introuvable');
    }
    void this.emitLifecycle(listing, 'VUE').catch(() => undefined);
    return this.toListing(listing);
  }

  async report(
    userId: string,
    id: string,
    input: ListingReportInput,
    ctx: Ctx,
  ): Promise<{ recu: true }> {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.ownerId === userId) {
      throw new BadRequestException('Vous ne pouvez pas signaler votre propre annonce');
    }
    const already = await this.prisma.listingReport.findFirst({
      where: { listingId: id, reporterId: userId },
      select: { id: true },
    });
    if (already) throw new ConflictException('Vous avez déjà signalé cette annonce');

    await this.prisma.listingReport.create({
      data: { listingId: id, reporterId: userId, motif: input.motif, details: input.details },
    });

    const openCount = await this.prisma.listingReport.count({
      where: { listingId: id, status: 'OUVERT' },
    });
    const active: ListingStatus[] = [ListingStatus.PUBLIEE, ListingStatus.RESERVEE];
    if (
      openCount >= LISTING_REPORT_SUSPEND_THRESHOLD &&
      active.includes(listing.status as ListingStatus)
    ) {
      await this.prisma.listing.update({
        where: { id },
        data: {
          status: ListingStatus.SUSPENDUE,
          moderationMotif: `Suspendue automatiquement après ${openCount} signalements`,
        },
      });
      await this.notify(listing.ownerId, 'LISTING_SUSPENDUE', {
        motif: 'Signalements multiples — en cours de vérification',
      });
      await this.notifyAdmins('LISTING_A_EXAMINER', { listingId: id, signalements: openCount });
    }

    await this.audit.record({
      actorId: userId,
      action: 'LISTING_REPORTED',
      entityType: 'Listing',
      entityId: id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif: input.motif },
    });
    await this.prisma.fraudSignal
      .create({
        data: {
          ipHash: this.hashing.pseudonymise(ctx.ip),
          pattern: `SIGNALEMENT_${input.motif}`,
          severite: 2,
        },
      })
      .catch(() => undefined);

    return { recu: true };
  }

  // ── Modération (admin) ────────────────────────────────────────────────────

  async listPending(): Promise<ListingModerationRow[]> {
    const rows = await this.prisma.listing.findMany({
      where: { status: ListingStatus.EN_MODERATION },
      orderBy: { createdAt: 'asc' },
      include: {
        owner: { select: { fullName: true, kycStatus: true } },
        _count: { select: { photos: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      titre: r.titre,
      transactionType: r.transactionType,
      type: r.propertyType,
      commune: r.commune,
      quartier: r.quartier,
      // loyerMensuel couvre déjà LOCATION_VENTE (mêmes colonnes que la location).
      montant: r.loyerMensuel ?? r.prixVente ?? r.tarifJournee ?? 0,
      proprietaireNom: r.owner.fullName,
      proprietaireKyc: r.owner.kycStatus,
      zoneNonDesservie: r.zoneNonDesservie,
      nbPhotos: r._count.photos,
      soumiseLe: r.createdAt.toISOString(),
    }));
  }

  async adminGet(id: string): Promise<ListingModerationView> {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: {
        photos: { orderBy: { ordre: 'asc' } },
        video: true,
        owner: { select: { kycStatus: true, phone: true } },
      },
    });
    if (!listing) throw new NotFoundException('Annonce introuvable');

    const base = await this.toMyListing(listing);
    const photosOriginales = await Promise.all(
      listing.photos.map(async (p) => ({
        id: p.id,
        viewUrl: await this.storage.createDownloadUrl(p.storageKey),
      })),
    );
    const videoOriginale = listing.video
      ? { viewUrl: await this.storage.createDownloadUrl(listing.video.storageKey) }
      : null;
    return {
      ...base,
      proprietaireKyc: listing.owner.kycStatus,
      proprietairePhone: listing.owner.phone,
      photosOriginales,
      videoOriginale,
    };
  }

  async moderate(
    adminId: string,
    id: string,
    input: ListingModerationInput,
    ctx: Ctx,
  ): Promise<ListingModerationView> {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: { owner: { select: { kycStatus: true } } },
    });
    if (!listing) throw new NotFoundException('Annonce introuvable');

    const status = listing.status as ListingStatus;
    if (input.decision === 'PUBLIER' || input.decision === 'REJETER') {
      if (status !== ListingStatus.EN_MODERATION) {
        throw new ConflictException("Cette annonce n'est pas en attente de modération");
      }
    } else if (
      !([ListingStatus.PUBLIEE, ListingStatus.RESERVEE, ListingStatus.EN_MODERATION] as ListingStatus[]).includes(
        status,
      )
    ) {
      throw new ConflictException('Cette annonce ne peut pas être suspendue dans son état actuel');
    }

    if (input.decision === 'PUBLIER') {
      const nbPhotos = await this.prisma.listingPhoto.count({ where: { listingId: id } });
      if (nbPhotos < LISTING_PHOTO_MIN) {
        throw new BadRequestException(`Au moins ${LISTING_PHOTO_MIN} photos sont requises`);
      }
    }

    let next: ListingStatus;
    let template: string;
    let verificationLevel = listing.verificationLevel as VerificationLevel;

    if (input.decision === 'PUBLIER') {
      next = ListingStatus.PUBLIEE;
      template = 'LISTING_PUBLIEE';
      verificationLevel =
        !listing.zoneNonDesservie && listing.owner.kycStatus === 'VERIFIE'
          ? VerificationLevel.DOCUMENTS_VERIFIES
          : VerificationLevel.NON_VERIFIE;
    } else if (input.decision === 'REJETER') {
      next = ListingStatus.REJETEE;
      template = 'LISTING_REJETEE';
    } else {
      next = ListingStatus.SUSPENDUE;
      template = 'LISTING_SUSPENDUE';
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.listing.update({
        where: { id },
        data: {
          status: next,
          verificationLevel,
          moderationMotif: input.motif ?? null,
          publishedAt:
            input.decision === 'PUBLIER' && !listing.publishedAt ? new Date() : listing.publishedAt,
        },
        include: {
          photos: { orderBy: { ordre: 'asc' } },
          video: true,
          owner: { select: { kycStatus: true, phone: true } },
        },
      });
      await tx.listingModeration.create({
        data: {
          listingId: id,
          moderatorId: adminId,
          approuve: input.decision === 'PUBLIER',
          note: input.motif ?? null,
        },
      });
      if (input.decision === 'PUBLIER') {
        const montant = u.loyerMensuel ?? u.prixVente;
        if (montant != null && u.surfaceM2 > 0) {
          await tx.marketSample.create({
            data: {
              transactionType: u.transactionType,
              commune: u.commune,
              quartier: u.quartier,
              propertyType: u.propertyType,
              category: u.category,
              surfaceM2: u.surfaceM2,
              montant,
              prixM2: Math.round((montant / u.surfaceM2) * 100) / 100,
              source: 'ANNONCE_PUBLIEE',
              listingId: u.id,
            },
          });
        }
      }
      await tx.notification.create({
        data: {
          userId: u.ownerId,
          channel: 'IN_APP',
          template,
          payload: input.motif ? { motif: input.motif } : {},
        },
      });
      return u;
    });

    if (input.decision === 'PUBLIER') {
      await this.emitLifecycle(updated, 'PUBLIEE');
    }
    await this.audit.record({
      actorId: adminId,
      action: `LISTING_${input.decision}`,
      entityType: 'Listing',
      entityId: id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif: input.motif ?? null },
    });

    const base = await this.toMyListing(updated);
    const photosOriginales = await Promise.all(
      updated.photos.map(async (p) => ({
        id: p.id,
        viewUrl: await this.storage.createDownloadUrl(p.storageKey),
      })),
    );
    const videoOriginale = updated.video
      ? { viewUrl: await this.storage.createDownloadUrl(updated.video.storageKey) }
      : null;
    return {
      ...base,
      proprietaireKyc: updated.owner.kycStatus,
      proprietairePhone: updated.owner.phone,
      photosOriginales,
      videoOriginale,
    };
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private async ownedOrThrow(userId: string, id: string): Promise<ListingWithPhotos> {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: { photos: { orderBy: { ordre: 'asc' } }, video: true },
    });
    if (!listing) throw new NotFoundException('Annonce introuvable');
    if (listing.ownerId !== userId) throw new ForbiddenException('Cette annonce ne vous appartient pas');
    return listing;
  }

  /**
   * Calcule le prix suggéré par le baromètre au moment du dépôt et l'écart (%) du
   * montant demandé par le bailleur. Best-effort : ne bloque jamais la création
   * d'annonce si le baromètre est indisponible.
   */
  private async capterPrixSuggere(
    input: CreateListingInput,
    montantDemande: number | undefined,
  ): Promise<{ prixSuggere: number | null; prixSuggereEcart: number | null }> {
    try {
      const res = await this.prixSuggere.suggerer({
        transactionType: input.transactionType,
        type: input.type,
        commune: input.commune,
        quartier: input.quartier,
        surfaceM2: input.surfaceM2,
      });
      if (!res.disponible || !res.suggestion) return { prixSuggere: null, prixSuggereEcart: null };
      const ecart =
        montantDemande && montantDemande > 0
          ? positionnerPrix(montantDemande, res.suggestion).ecartPct
          : null;
      return { prixSuggere: res.suggestion.montantSuggere, prixSuggereEcart: ecart };
    } catch (e) {
      this.logger.warn(`Prix suggéré non calculé : ${(e as Error).message}`);
      return { prixSuggere: null, prixSuggereEcart: null };
    }
  }

  private async resolveAgreedOrganisation(userId: string): Promise<string | null> {
    const membership = await this.prisma.organisationMember.findFirst({
      where: { userId, organisation: { status: 'AGREEE' } },
      select: { organisationId: true },
    });
    return membership?.organisationId ?? null;
  }

  private rattachementsOf(l: {
    compteurCie: string | null;
    compteurSodeci: string | null;
    referenceFonciere: string | null;
  }): RattachementType[] {
    const out: RattachementType[] = [];
    if (l.compteurCie) out.push(RattachementType.COMPTEUR_CIE);
    if (l.compteurSodeci) out.push(RattachementType.COMPTEUR_SODECI);
    if (l.referenceFonciere) out.push(RattachementType.REFERENCE_FONCIERE);
    return out;
  }

  /**
   * Vérifie qu'aucune annonce active ne revendique déjà le même bien :
   * par identifiant (compteur / référence foncière) ou, en zone non desservie,
   * par proximité GPS.
   */
  private async assertRattachementLibre(
    input: {
      compteurCie?: string | null;
      compteurSodeci?: string | null;
      referenceFonciere?: string | null;
      zoneNonDesservie: boolean;
      type: string;
      geo: { lat: number; lng: number };
    },
    selfId: string | null,
  ): Promise<void> {
    const notReleased: Prisma.ListingWhereInput = {
      status: { notIn: RELEASED },
      ...(selfId ? { id: { not: selfId } } : {}),
    };

    const idClauses: Prisma.ListingWhereInput[] = [];
    if (input.compteurCie) idClauses.push({ compteurCie: input.compteurCie });
    if (input.compteurSodeci) idClauses.push({ compteurSodeci: input.compteurSodeci });
    if (input.referenceFonciere) idClauses.push({ referenceFonciere: input.referenceFonciere });
    if (idClauses.length > 0) {
      const clash = await this.prisma.listing.findFirst({
        where: { ...notReleased, OR: idClauses },
        select: { id: true },
      });
      if (clash) {
        throw new ConflictException(
          'Un logement avec ce compteur ou cette référence foncière est déjà listé. ' +
            'Si vous êtes le propriétaire légitime, contactez le support.',
        );
      }
    }

    if (input.zoneNonDesservie && input.geo.lat !== 0 && input.geo.lng !== 0) {
      const box = boundingBox(input.geo, LISTING_GEO_DEDUP_METERS);
      const nearby = await this.prisma.listing.findMany({
        where: {
          ...notReleased,
          propertyType: input.type as PrismaListing['propertyType'],
          latitude: { gte: box.minLat, lte: box.maxLat },
          longitude: { gte: box.minLng, lte: box.maxLng },
        },
        select: { latitude: true, longitude: true },
      });
      const collision = nearby.some(
        (n) =>
          n.latitude != null &&
          n.longitude != null &&
          haversineMeters(input.geo, { lat: n.latitude, lng: n.longitude }) <
            LISTING_GEO_DEDUP_METERS,
      );
      if (collision) {
        throw new ConflictException(
          'Un logement de même type est déjà listé à cette position. ' +
            'En zone non desservie, un seul bien par emplacement est autorisé — contactez le support si c’est une erreur.',
        );
      }
    }
  }

  private async notify(userId: string, template: string, payload: Prisma.InputJsonValue): Promise<void> {
    await this.prisma.notification
      .create({ data: { userId, channel: 'IN_APP', template, payload } })
      .catch((e) => this.logger.warn(`Notification ${template} non créée : ${(e as Error).message}`));
  }

  private async notifyAdmins(template: string, payload: Prisma.InputJsonValue): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: { role: UserRole.ADMIN },
      select: { id: true },
    });
    await Promise.all(admins.map((a) => this.notify(a.id, template, payload)));
  }

  private async emitLifecycle(l: PrismaListing, event: string): Promise<void> {
    const joursExposition =
      event === 'PUBLIEE'
        ? 0
        : l.publishedAt
          ? Math.round((Date.now() - l.publishedAt.getTime()) / 86_400_000)
          : null;
    await this.prisma.listingLifecycleEvent
      .create({
        data: {
          listingId: l.id,
          event,
          transactionType: l.transactionType,
          commune: l.commune,
          propertyType: l.propertyType,
          surfaceM2: l.surfaceM2,
          montantAffiche: l.loyerMensuel ?? l.prixVente ?? l.tarifJournee ?? 0,
          joursExposition,
        },
      })
      .catch((e) =>
        this.logger.warn(`Événement analytics ${event} non écrit : ${(e as Error).message}`),
      );
  }

  private photoUrl(p: ListingPhoto | undefined): string | null {
    return p?.watermarkedKey ? this.storage.publicUrl(p.watermarkedKey) : null;
  }

  /** Vue publique de la vidéo de visite — `null` si aucune vidéo déposée. */
  private videoOf(v: PrismaListingVideo | null | undefined): Listing['video'] {
    if (!v) return null;
    return {
      id: v.id,
      url: v.watermarkedKey ? this.storage.publicUrl(v.watermarkedKey) : null,
      posterUrl: v.posterKey ? this.storage.publicUrl(v.posterKey) : null,
      durationSeconds: v.durationSeconds,
      pretPourAffichage: v.processedAt != null,
    };
  }

  /** Vue des conditions courte durée — `null` hors annonce `COURTE_DUREE`. */
  private courteDureeOf(l: PrismaListing): Listing['courteDuree'] {
    if (l.transactionType !== TransactionType.COURTE_DUREE || l.tarifJournee == null) return null;
    return {
      tarifJournee: l.tarifJournee,
      tarifDemiJournee: l.tarifDemiJournee,
      sejourProlongeSeuilNuits: l.sejourProlongeSeuilNuits,
      sejourProlongeRemisePct: l.sejourProlongeRemisePct,
      sejourMinNuits: l.sejourMinNuits ?? 1,
      sejourMaxNuits: l.sejourMaxNuits,
      capaciteVoyageurs: l.capaciteVoyageurs ?? 1,
      heureArriveeDebut: l.heureArriveeDebut ?? '14:00',
      heureArriveeFin: l.heureArriveeFin ?? '21:00',
      heureDepart: l.heureDepart ?? '11:00',
      animauxAutorises: l.animauxAutorises ?? false,
      fumeurAutorise: l.fumeurAutorise ?? false,
      mineursAutorises: l.mineursAutorises ?? true,
      fetesAutorisees: l.fetesAutorisees ?? false,
      reglesComplementaires: l.reglesComplementaires,
      politiqueAnnulation: (l.politiqueAnnulation ?? 'MODEREE') as NonNullable<
        Listing['courteDuree']
      >['politiqueAnnulation'],
    };
  }

  private auM2(montant: number | null, surface: number): number | null {
    if (montant == null || surface <= 0) return null;
    return Math.round((montant / surface) * 100) / 100;
  }

  private toSummary(
    l: PrismaListing & { photos: ListingPhoto[]; video?: PrismaListingVideo | null },
  ): ListingSummary {
    return {
      id: l.id,
      titre: l.titre,
      transactionType: l.transactionType,
      type: l.propertyType,
      categorie: l.category,
      commune: l.commune,
      quartier: l.quartier,
      surfaceM2: l.surfaceM2,
      nombrePieces: l.nombrePieces,
      meuble: l.meuble,
      loyerMensuel: l.loyerMensuel,
      loyerM2: this.auM2(l.loyerMensuel, l.surfaceM2),
      prixVente: l.prixVente,
      prixVenteM2: this.auM2(l.prixVente, l.surfaceM2),
      tarifJournee: l.tarifJournee,
      prixConvenu: l.prixConvenu,
      status: l.status as ListingStatus,
      verificationLevel: l.verificationLevel as VerificationLevel,
      zoneNonDesservie: l.zoneNonDesservie,
      photoUrl: this.photoUrl(l.photos[0]),
      publieLe: l.publishedAt?.toISOString() ?? null,
      enAvant: l.boostedUntil != null && l.boostedUntil.getTime() > Date.now(),
      aVideo: l.video?.processedAt != null,
    };
  }

  private async toListing(l: ListingWithPhotos): Promise<Listing> {
    const proprietaire = await this.users.getPublicProfile(l.ownerId);
    return {
      ...this.toSummary(l),
      description: l.description,
      adresseDeclaree: l.adresseDeclaree,
      reperes: l.reperes,
      geo: l.latitude != null && l.longitude != null ? { lat: l.latitude, lng: l.longitude } : null,
      avanceDemandee: l.avanceDemandee,
      cautionDemandee: l.cautionDemandee,
      avanceMois:
        l.loyerMensuel && l.avanceDemandee != null
          ? Math.round((l.avanceDemandee / l.loyerMensuel) * 10) / 10
          : null,
      cautionMois:
        l.loyerMensuel && l.cautionDemandee != null
          ? Math.round((l.cautionDemandee / l.loyerMensuel) * 10) / 10
          : null,
      indivision: l.indivision,
      partAchatPourcentage: l.partAchatPourcentage,
      dureeOptionMois: l.dureeOptionMois,
      courteDuree: this.courteDureeOf(l),
      rattachements: this.rattachementsOf(l),
      photos: l.photos.map((p) => ({
        id: p.id,
        url: this.photoUrl(p),
        pretPourAffichage: p.processedAt != null,
      })),
      video: this.videoOf(l.video),
      proprietaire: {
        id: proprietaire.id,
        fullName: proprietaire.fullName,
        monbailScore: proprietaire.monbailScore,
        badges: proprietaire.badges,
      },
    };
  }

  private async toMyListing(l: ListingWithPhotos): Promise<MyListing> {
    return {
      ...(await this.toListing(l)),
      compteurCie: l.compteurCie,
      compteurSodeci: l.compteurSodeci,
      referenceFonciere: l.referenceFonciere,
      motifModeration: l.moderationMotif,
      modifiable: EDITABLE.includes(l.status as ListingStatus),
      prixSuggere: l.prixSuggere,
      prixSuggereEcart: l.prixSuggereEcart,
    };
  }
}
