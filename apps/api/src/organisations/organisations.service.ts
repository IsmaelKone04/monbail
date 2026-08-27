import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrganisationRole,
  OrganisationStatus,
  UserRole,
  type AgencyOnboardingInput,
  type OrganisationDecisionInput,
  type OrganisationSummary,
  type OrganisationView,
} from '@monbail/domain';
import type { KycDocumentType as KycDocumentTypeT } from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async onboard(
    userId: string,
    input: AgencyOnboardingInput,
    ctx: { ip: string | null; userAgent: string | null },
  ): Promise<OrganisationView> {
    const existingMembership = await this.prisma.organisationMember.findFirst({
      where: { userId },
      select: { organisationId: true },
    });
    if (existingMembership) {
      throw new ConflictException('Vous êtes déjà rattaché à une agence');
    }

    const clash = await this.prisma.organisation.findFirst({
      where: {
        OR: [{ rccm: input.rccm }, { numeroAgrement: input.numeroAgrement }],
      },
      select: { rccm: true, numeroAgrement: true },
    });
    if (clash) {
      const champ = clash.rccm === input.rccm ? 'RCCM' : "numéro d'agrément";
      throw new ConflictException(`Une agence est déjà enregistrée avec ce ${champ}`);
    }

    for (const doc of input.documents) {
      this.storage.assertOwnedKey(doc.storageKey, 'ORG_DOC', userId);
    }

    const org = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organisation.create({
        data: {
          raisonSociale: input.raisonSociale,
          rccm: input.rccm,
          numeroAgrement: input.numeroAgrement,
          status: OrganisationStatus.EN_ATTENTE,
          ownerId: userId,
          documents: {
            create: input.documents.map((d) => ({ type: d.type, storageKey: d.storageKey })),
          },
          members: {
            create: { userId, role: OrganisationRole.PROPRIETAIRE_ORG },
          },
        },
      });
      await tx.user.update({ where: { id: userId }, data: { role: UserRole.GESTIONNAIRE } });
      return created;
    });

    await this.audit.record({
      actorId: userId,
      action: 'ORG_ONBOARDING_SUBMITTED',
      entityType: 'Organisation',
      entityId: org.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { rccm: input.rccm, numeroAgrement: input.numeroAgrement },
    });

    return this.getForUser(userId);
  }

  async getForUser(userId: string): Promise<OrganisationView> {
    const membership = await this.prisma.organisationMember.findFirst({
      where: { userId },
      include: {
        organisation: {
          include: {
            documents: { orderBy: { createdAt: 'asc' } },
            _count: { select: { members: true } },
          },
        },
      },
    });
    if (!membership) throw new NotFoundException("Vous n'êtes rattaché à aucune agence");
    const org = membership.organisation;

    return {
      id: org.id,
      raisonSociale: org.raisonSociale,
      rccm: org.rccm,
      numeroAgrement: org.numeroAgrement,
      status: org.status as OrganisationStatus,
      myRole: membership.role as OrganisationRole,
      memberCount: org._count.members,
      createdAt: org.createdAt.toISOString(),
      documents: await Promise.all(
        org.documents.map(async (d) => ({
          id: d.id,
          type: d.type as KycDocumentTypeT,
          createdAt: d.createdAt.toISOString(),
          viewUrl: await this.storage.createDownloadUrl(d.storageKey),
        })),
      ),
    };
  }

  async listPending(): Promise<OrganisationSummary[]> {
    const orgs = await this.prisma.organisation.findMany({
      where: { status: OrganisationStatus.EN_ATTENTE },
      orderBy: { createdAt: 'asc' },
      include: { owner: { select: { fullName: true } } },
    });
    return orgs.map((o) => ({
      id: o.id,
      raisonSociale: o.raisonSociale,
      rccm: o.rccm,
      numeroAgrement: o.numeroAgrement,
      status: o.status as OrganisationStatus,
      ownerName: o.owner.fullName,
      submittedAt: o.createdAt.toISOString(),
    }));
  }

  adminGet(organisationId: string): Promise<OrganisationView> {
    return this.getByIdForAdmin(organisationId);
  }

  async decide(
    adminId: string,
    organisationId: string,
    input: OrganisationDecisionInput,
    ctx: { ip: string | null; userAgent: string | null },
  ): Promise<OrganisationView> {
    const org = await this.prisma.organisation.findUnique({ where: { id: organisationId } });
    if (!org) throw new NotFoundException('Agence introuvable');
    if (org.status !== OrganisationStatus.EN_ATTENTE) {
      throw new BadRequestException("Cette demande n'est pas en attente");
    }
    if (input.decision === 'REJETEE' && !input.motif) {
      throw new BadRequestException('Un motif est obligatoire pour un rejet');
    }

    const approved = input.decision === 'AGREEE';
    await this.prisma.$transaction(async (tx) => {
      await tx.organisation.update({
        where: { id: organisationId },
        data: { status: approved ? OrganisationStatus.AGREEE : OrganisationStatus.REJETEE },
      });
      if (!approved) {
        await tx.user.update({ where: { id: org.ownerId }, data: { role: UserRole.PROPRIETAIRE } });
      }
      await tx.notification.create({
        data: {
          userId: org.ownerId,
          channel: 'IN_APP',
          template: approved ? 'AGENCE_AGREEE' : 'AGENCE_REJETEE',
          payload: approved ? {} : { motif: input.motif ?? '' },
        },
      });
    });

    await this.audit.record({
      actorId: adminId,
      action: approved ? 'ORG_APPROVED' : 'ORG_REJECTED',
      entityType: 'Organisation',
      entityId: organisationId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif: input.motif ?? null },
    });

    return this.getByIdForAdmin(organisationId);
  }

  private async getByIdForAdmin(organisationId: string): Promise<OrganisationView> {
    const org = await this.prisma.organisation.findUnique({
      where: { id: organisationId },
      include: {
        documents: { orderBy: { createdAt: 'asc' } },
        _count: { select: { members: true } },
      },
    });
    if (!org) throw new NotFoundException('Agence introuvable');
    return {
      id: org.id,
      raisonSociale: org.raisonSociale,
      rccm: org.rccm,
      numeroAgrement: org.numeroAgrement,
      status: org.status as OrganisationStatus,
      myRole: null,
      memberCount: org._count.members,
      createdAt: org.createdAt.toISOString(),
      documents: await Promise.all(
        org.documents.map(async (d) => ({
          id: d.id,
          type: d.type as KycDocumentTypeT,
          createdAt: d.createdAt.toISOString(),
          viewUrl: await this.storage.createDownloadUrl(d.storageKey),
        })),
      ),
    };
  }
}
