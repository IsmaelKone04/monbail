import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  Prisma,
  ServiceProvider as PrismaProvider,
  ServiceRequest as PrismaRequest,
} from '@prisma/client';
import {
  SERVICE_DEMENAGEMENT_BASE,
  SERVICE_MENAGE_BASE,
  estimerService,
  type AdminServiceProviderUpdateInput,
  type AdminServiceRequestUpdateInput,
  type CreateServiceProviderInput,
  type CreateServiceRequestInput,
  type EstimationServiceView,
  type RateServiceRequestInput,
  type ServiceEstimationInput,
  type ServiceOffre,
  type ServiceProviderPublic,
  type ServiceProviderView,
  type ServiceRequestListItem,
  type ServiceRequestView,
  type ServiceType,
} from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';
import { AuditService } from '../common/audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Ctx = { ip: string | null; userAgent: string | null };

/** Statuts depuis lesquels l'usager peut encore annuler lui-même. */
const ANNULABLES = new Set(['NOUVELLE', 'EN_QUALIFICATION', 'DEVIS_ENVOYE', 'PLANIFIEE']);

@Injectable()
export class ServicesService {
  private readonly logger = new Logger(ServicesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  offres(): ServiceOffre[] {
    return [
      {
        type: 'DEMENAGEMENT',
        titre: 'Déménagement',
        description:
          'Une équipe transporte vos biens vers votre nouveau logement. Camion, main-d’œuvre et manutention compris.',
        inclus: [
          'Chargement, transport et déchargement',
          'Protection du mobilier fragile',
          'Option emballage / déballage des cartons',
          'Prestataires référencés et assurés',
        ],
        aPartirDe: SERVICE_DEMENAGEMENT_BASE.PETIT,
      },
      {
        type: 'MENAGE',
        titre: 'Ménage',
        description:
          'On nettoie et on prépare votre nouvelle demeure avant votre installation — ou l’ancienne avant l’état des lieux de sortie.',
        inclus: [
          'Nettoyage complet sols, sanitaires et cuisine',
          'Option nettoyage approfondi après travaux',
          'Option vitres et baies vitrées',
          'Produits et matériel fournis',
        ],
        aPartirDe: SERVICE_MENAGE_BASE.PETIT,
      },
    ];
  }

  estimer(input: ServiceEstimationInput): EstimationServiceView {
    return estimerService(input);
  }

  private assertEnabled(): void {
    if (!this.config.get('SERVICE_MARKETPLACE_ENABLED')) {
      throw new BadRequestException(
        'Les services (déménagement, ménage) ne sont pas encore disponibles dans votre zone.',
      );
    }
  }

  async create(
    userId: string,
    input: CreateServiceRequestInput,
    ctx: Ctx,
  ): Promise<ServiceRequestView> {
    this.assertEnabled();
    const estimation = estimerService(input);
    const reference = `SRV-${randomUUID().slice(0, 5).toUpperCase()}`;

    const created = await this.prisma.serviceRequest.create({
      data: {
        reference,
        requesterId: userId,
        type: input.type,
        taille: estimation.taille,
        commune: input.commune,
        quartier: input.quartier ?? null,
        adresse: input.adresse ?? null,
        surfaceM2: input.surfaceM2,
        nombrePieces: input.nombrePieces,
        communeDepart: input.type === 'DEMENAGEMENT' ? (input.communeDepart ?? null) : null,
        distance: input.type === 'DEMENAGEMENT' ? (input.distance ?? 'MEME_COMMUNE') : null,
        etagesSansAscenseur:
          input.type === 'DEMENAGEMENT' ? (input.etagesSansAscenseur ?? null) : null,
        emballage: input.type === 'DEMENAGEMENT' ? Boolean(input.emballage) : false,
        menageApprofondi: input.type === 'MENAGE' ? Boolean(input.menageApprofondi) : false,
        vitres: input.type === 'MENAGE' ? Boolean(input.vitres) : false,
        dateSouhaitee: input.dateSouhaitee ?? null,
        notes: input.notes ?? null,
        montantEstime: estimation.montantEstime,
        fourchetteBasse: estimation.fourchetteBasse,
        fourchetteHaute: estimation.fourchetteHaute,
        hypotheses: estimation.hypotheses,
        escrowId: input.escrowId ?? null,
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'SERVICE_DEMANDE_CREEE',
      entityType: 'ServiceRequest',
      entityId: created.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { type: input.type, reference, montantEstime: estimation.montantEstime },
    });
    await this.notifyAdmins('SERVICE_DEMANDE_RECUE', {
      reference,
      type: input.type,
      commune: input.commune,
    });

    return this.view(created.id, userId, false);
  }

  async listMine(userId: string): Promise<ServiceRequestListItem[]> {
    const rows = await this.prisma.serviceRequest.findMany({
      where: { requesterId: userId },
      orderBy: { createdAt: 'desc' },
      include: { prestataire: { select: { nom: true } } },
    });
    return rows.map((r) => this.toListItem(r));
  }

  async getMine(userId: string, id: string): Promise<ServiceRequestView> {
    await this.assertRequester(id, userId);
    return this.view(id, userId, false);
  }

  async cancel(userId: string, id: string): Promise<ServiceRequestView> {
    const req = await this.assertRequester(id, userId);
    if (!ANNULABLES.has(req.status)) {
      throw new BadRequestException(
        'Cette demande ne peut plus être annulée — contactez le support.',
      );
    }
    await this.prisma.serviceRequest.update({ where: { id }, data: { status: 'ANNULEE' } });
    await this.notifyAdmins('SERVICE_DEMANDE_ANNULEE', { reference: req.reference });
    return this.view(id, userId, false);
  }

  async rate(
    userId: string,
    id: string,
    input: RateServiceRequestInput,
  ): Promise<ServiceRequestView> {
    const req = await this.assertRequester(id, userId);
    if (req.status !== 'REALISEE') {
      throw new BadRequestException('Vous pourrez noter la prestation une fois réalisée.');
    }
    if (req.note != null) {
      throw new BadRequestException('Vous avez déjà noté cette prestation.');
    }
    await this.prisma.serviceRequest.update({
      where: { id },
      data: {
        note: input.note,
        commentaire: input.commentaire ?? null,
        evalueeLe: new Date(),
      },
    });
    if (req.prestataireId) await this.recomputeProviderRating(req.prestataireId);
    return this.view(id, userId, false);
  }

  async publicProviders(type?: ServiceType): Promise<ServiceProviderPublic[]> {
    const rows = await this.prisma.serviceProvider.findMany({
      where: { actif: true, ...(type ? { type } : {}) },
      orderBy: [{ nbAvis: 'desc' }, { nom: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      nom: r.nom,
      type: r.type,
      communes: r.communes,
      noteMoyenne: r.noteMoyenne,
      nbAvis: r.nbAvis,
    }));
  }

  // ── Admin ──────────────────────────────────────────────────────────────────

  async adminList(status?: string, type?: string): Promise<ServiceRequestListItem[]> {
    const rows = await this.prisma.serviceRequest.findMany({
      where: {
        ...(status ? { status: status as PrismaRequest['status'] } : {}),
        ...(type ? { type: type as ServiceType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { prestataire: { select: { nom: true } } },
    });
    return rows.map((r) => this.toListItem(r));
  }

  async adminGet(id: string): Promise<ServiceRequestView> {
    await this.load(id);
    return this.view(id, null, true);
  }

  async adminUpdate(
    adminId: string,
    id: string,
    input: AdminServiceRequestUpdateInput,
  ): Promise<ServiceRequestView> {
    const req = await this.load(id);
    const data: Prisma.ServiceRequestUpdateInput = {};

    if (input.montantDevis !== undefined) data.montantDevis = input.montantDevis;
    if (input.dateProgrammee !== undefined) data.dateProgrammee = input.dateProgrammee;
    if (input.messagePrestataire !== undefined) {
      data.messagePrestataire = input.messagePrestataire || null;
    }
    if (input.noteInterne !== undefined) data.noteInterne = input.noteInterne || null;

    if (input.prestataireId !== undefined) {
      data.prestataire =
        input.prestataireId === null
          ? { disconnect: true }
          : { connect: { id: input.prestataireId } };
    }

    if (input.status) {
      const devisFinal = input.montantDevis ?? req.montantDevis;
      const dateFinale = input.dateProgrammee ?? req.dateProgrammee;
      if (input.status === 'DEVIS_ENVOYE' && !devisFinal) {
        throw new BadRequestException('Renseignez le montant du devis avant de l’envoyer.');
      }
      if (input.status === 'PLANIFIEE' && !dateFinale) {
        throw new BadRequestException('Renseignez la date d’intervention avant de planifier.');
      }
      data.status = input.status;
    }

    await this.prisma.serviceRequest.update({ where: { id }, data });

    await this.audit.record({
      actorId: adminId,
      action: 'SERVICE_DEMANDE_MAJ',
      entityType: 'ServiceRequest',
      entityId: id,
      metadata: { status: input.status ?? null, prestataireId: input.prestataireId ?? null },
    });

    if (input.status && input.status !== req.status) {
      await this.notifications.push(req.requesterId, 'SERVICE_STATUT', {
        reference: req.reference,
        status: input.status,
        type: req.type,
      });
    } else if (input.messagePrestataire) {
      await this.notifications.push(req.requesterId, 'SERVICE_MESSAGE', {
        reference: req.reference,
      });
    }

    return this.view(id, null, true);
  }

  async adminListProviders(): Promise<ServiceProviderView[]> {
    const rows = await this.prisma.serviceProvider.findMany({ orderBy: { createdAt: 'desc' } });
    return rows.map((r) => this.toProviderView(r));
  }

  async adminCreateProvider(input: CreateServiceProviderInput): Promise<ServiceProviderView> {
    const row = await this.prisma.serviceProvider.create({
      data: {
        nom: input.nom,
        type: input.type,
        communes: input.communes,
        telephone: input.telephone,
        email: input.email ?? null,
        actif: input.actif,
      },
    });
    return this.toProviderView(row);
  }

  async adminUpdateProvider(
    id: string,
    input: AdminServiceProviderUpdateInput,
  ): Promise<ServiceProviderView> {
    const existing = await this.prisma.serviceProvider.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Prestataire introuvable');
    const row = await this.prisma.serviceProvider.update({
      where: { id },
      data: {
        ...(input.nom !== undefined ? { nom: input.nom } : {}),
        ...(input.communes !== undefined ? { communes: input.communes } : {}),
        ...(input.telephone !== undefined ? { telephone: input.telephone } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.actif !== undefined ? { actif: input.actif } : {}),
      },
    });
    return this.toProviderView(row);
  }

  // ── Privé ──────────────────────────────────────────────────────────────────

  private async recomputeProviderRating(prestataireId: string): Promise<void> {
    const agg = await this.prisma.serviceRequest.aggregate({
      where: { prestataireId, note: { not: null } },
      _avg: { note: true },
      _count: { note: true },
    });
    await this.prisma.serviceProvider.update({
      where: { id: prestataireId },
      data: {
        noteMoyenne: agg._avg.note != null ? Math.round(agg._avg.note * 10) / 10 : null,
        nbAvis: agg._count.note,
      },
    });
  }

  private async load(id: string): Promise<PrismaRequest> {
    const r = await this.prisma.serviceRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Demande introuvable');
    return r;
  }

  private async assertRequester(id: string, userId: string): Promise<PrismaRequest> {
    const r = await this.load(id);
    if (r.requesterId !== userId) {
      throw new ForbiddenException('Cette demande ne vous appartient pas');
    }
    return r;
  }

  private async view(
    id: string,
    _viewerId: string | null,
    includeInternal: boolean,
  ): Promise<ServiceRequestView> {
    const r = await this.prisma.serviceRequest.findUniqueOrThrow({
      where: { id },
      include: { prestataire: { select: { nom: true, telephone: true } } },
    });
    return {
      id: r.id,
      reference: r.reference,
      type: r.type,
      status: r.status,
      taille: r.taille,
      commune: r.commune,
      quartier: r.quartier,
      adresse: r.adresse,
      communeDepart: r.communeDepart,
      distance: r.distance,
      surfaceM2: r.surfaceM2,
      nombrePieces: r.nombrePieces,
      options: {
        etagesSansAscenseur: r.etagesSansAscenseur,
        emballage: r.emballage,
        menageApprofondi: r.menageApprofondi,
        vitres: r.vitres,
      },
      dateSouhaitee: r.dateSouhaitee?.toISOString() ?? null,
      notes: r.notes,
      montantEstime: r.montantEstime,
      fourchetteBasse: r.fourchetteBasse,
      fourchetteHaute: r.fourchetteHaute,
      hypotheses: Array.isArray(r.hypotheses) ? (r.hypotheses as string[]) : [],
      prestataireNom: r.prestataire?.nom ?? null,
      // Le téléphone du prestataire n'est communiqué qu'une fois l'intervention planifiée.
      prestataireTelephone:
        r.prestataire && (r.status === 'PLANIFIEE' || r.status === 'REALISEE')
          ? r.prestataire.telephone
          : null,
      montantDevis: r.montantDevis,
      dateProgrammee: r.dateProgrammee?.toISOString() ?? null,
      messagePrestataire: r.messagePrestataire,
      noteInterne: includeInternal ? r.noteInterne : null,
      escrowId: includeInternal ? r.escrowId : null,
      note: r.note,
      commentaire: r.commentaire,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private toListItem(
    r: PrismaRequest & { prestataire: { nom: string } | null },
  ): ServiceRequestListItem {
    return {
      id: r.id,
      reference: r.reference,
      type: r.type,
      status: r.status,
      commune: r.commune,
      montantEstime: r.montantEstime,
      montantDevis: r.montantDevis,
      dateProgrammee: r.dateProgrammee?.toISOString() ?? null,
      prestataireNom: r.prestataire?.nom ?? null,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private toProviderView(r: PrismaProvider): ServiceProviderView {
    return {
      id: r.id,
      nom: r.nom,
      type: r.type,
      communes: r.communes,
      telephone: r.telephone,
      email: r.email,
      actif: r.actif,
      noteMoyenne: r.noteMoyenne,
      nbAvis: r.nbAvis,
      createdAt: r.createdAt.toISOString(),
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
