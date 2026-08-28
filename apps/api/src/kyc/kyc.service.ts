import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  KycDocumentStatus,
  KycStatus,
  ScoreEventReason,
  type KycDecisionInput,
  type KycDocumentView,
  type KycDossier,
  type KycSubmitInput,
} from '@monbail/domain';
import type { KycDocumentType as KycDocumentTypeT, MobileMoneyOperator } from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { HashingService } from '../common/crypto/hashing.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScoreService } from '../reputation/score.service.js';
import { StorageService } from '../storage/storage.service.js';

/** Pièces exigées selon le rôle pour lever le KYC. */
const REQUIRED_DOCS: Record<'INDIVIDU', KycDocumentTypeT[]> = {
  INDIVIDU: ['CNI_RECTO', 'CNI_VERSO', 'SELFIE'],
};

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly hashing: HashingService,
    private readonly score: ScoreService,
  ) {}

  async getOwnDossier(userId: string): Promise<KycDossier> {
    return this.buildDossier(userId, { withViewUrls: true });
  }

  async submit(
    userId: string,
    input: KycSubmitInput,
    ctx: { ip: string | null; userAgent: string | null },
  ): Promise<KycDossier> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.kycStatus === KycStatus.VERIFIE) {
      throw new ConflictException('Votre identité est déjà vérifiée');
    }
    if (user.kycStatus === KycStatus.SUSPENDU) {
      throw new ForbiddenException('Dossier KYC suspendu — contactez le support');
    }

    // Contrôle de complétude minimale.
    const types = new Set(input.documents.map((d) => d.type));
    const missing = REQUIRED_DOCS.INDIVIDU.filter((t) => !types.has(t));
    if (missing.length > 0) {
      throw new BadRequestException(`Pièces manquantes : ${missing.join(', ')}`);
    }

    // Chaque clé doit provenir du dépôt KYC de CET utilisateur.
    for (const doc of input.documents) {
      this.storage.assertOwnedKey(doc.storageKey, 'KYC', userId);
    }

    // Le compte Mobile Money déclaré ne doit pas être déjà rattaché à un autre compte.
    const mmClash = await this.prisma.mobileMoneyAccount.findFirst({
      where: {
        operator: input.mobileMoney.operator,
        phone: input.mobileMoney.phone,
        userId: { not: userId },
      },
      select: { id: true },
    });
    if (mmClash) {
      throw new ConflictException('Ce compte Mobile Money est déjà rattaché à un autre utilisateur');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.kycDocument.deleteMany({
        where: { userId, status: KycDocumentStatus.EN_ATTENTE },
      });
      await tx.kycDocument.createMany({
        data: input.documents.map((d) => ({
          userId,
          type: d.type,
          storageKey: d.storageKey,
          status: KycDocumentStatus.EN_ATTENTE,
        })),
      });
      await tx.mobileMoneyAccount.upsert({
        where: {
          operator_phone: {
            operator: input.mobileMoney.operator,
            phone: input.mobileMoney.phone,
          },
        },
        create: {
          userId,
          operator: input.mobileMoney.operator,
          phone: input.mobileMoney.phone,
          accountName: input.mobileMoney.accountName,
        },
        update: { accountName: input.mobileMoney.accountName, verifiedAt: null },
      });
      await tx.user.update({ where: { id: userId }, data: { kycStatus: KycStatus.EN_COURS } });
    });

    await this.audit.record({
      actorId: userId,
      action: 'KYC_SUBMITTED',
      entityType: 'User',
      entityId: userId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: {
        documents: input.documents.map((d) => d.type),
        mmOperator: input.mobileMoney.operator,
        mmAccountHash: this.hashing.pseudonymise(
          `${input.mobileMoney.operator}:${input.mobileMoney.phone}`,
        ),
      },
    });

    return this.buildDossier(userId, { withViewUrls: true });
  }

  // ── Administration ─────────────────────────────────────────────────────────

  async listPending(): Promise<Array<{ userId: string; fullName: string; phone: string; submittedAt: string }>> {
    const users = await this.prisma.user.findMany({
      where: { kycStatus: KycStatus.EN_COURS },
      orderBy: { updatedAt: 'asc' },
      select: {
        id: true,
        fullName: true,
        phone: true,
        kycDocuments: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
      },
    });
    return users.map((u) => ({
      userId: u.id,
      fullName: u.fullName,
      phone: u.phone,
      submittedAt: (u.kycDocuments[0]?.createdAt ?? new Date()).toISOString(),
    }));
  }

  adminGetDossier(userId: string): Promise<KycDossier> {
    return this.buildDossier(userId, { withViewUrls: true });
  }

  async decide(
    adminId: string,
    input: KycDecisionInput,
    ctx: { ip: string | null; userAgent: string | null },
  ): Promise<KycDossier> {
    const user = await this.prisma.user.findUnique({ where: { id: input.userId } });
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    if (user.kycStatus !== KycStatus.EN_COURS) {
      throw new BadRequestException("Ce dossier n'est pas en attente de décision");
    }
    if (input.decision === 'REJETE' && !input.motif) {
      throw new BadRequestException('Un motif est obligatoire pour un rejet');
    }

    const verified = input.decision === 'VERIFIE';
    await this.prisma.$transaction(async (tx) => {
      await tx.kycDocument.updateMany({
        where: { userId: input.userId, status: KycDocumentStatus.EN_ATTENTE },
        data: {
          status: verified ? KycDocumentStatus.VALIDE : KycDocumentStatus.REJETE,
          rejectionReason: verified ? null : (input.motif ?? null),
          reviewedById: adminId,
          reviewedAt: new Date(),
        },
      });
      if (verified) {
        await tx.mobileMoneyAccount.updateMany({
          where: { userId: input.userId, verifiedAt: null },
          data: { verifiedAt: new Date() },
        });
      }
      await tx.user.update({
        where: { id: input.userId },
        data: { kycStatus: verified ? KycStatus.VERIFIE : KycStatus.REJETE },
      });
      await tx.notification.create({
        data: {
          userId: input.userId,
          channel: 'IN_APP',
          template: verified ? 'KYC_VALIDE' : 'KYC_REJETE',
          payload: verified ? {} : { motif: input.motif ?? '' },
        },
      });
    });

    await this.audit.record({
      actorId: adminId,
      action: verified ? 'KYC_APPROVED' : 'KYC_REJECTED',
      entityType: 'User',
      entityId: input.userId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { motif: input.motif ?? null },
    });

    if (verified) {
      await this.score.record(input.userId, ScoreEventReason.KYC_VERIFIE, 'kyc-verifie');
    }

    return this.buildDossier(input.userId, { withViewUrls: true });
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  private async buildDossier(
    userId: string,
    opts: { withViewUrls: boolean },
  ): Promise<KycDossier> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        kycDocuments: { orderBy: { createdAt: 'desc' } },
        mobileMoneyAccounts: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!user) throw new NotFoundException('Compte introuvable');

    const documents: KycDocumentView[] = await Promise.all(
      user.kycDocuments.map(async (doc) => ({
        id: doc.id,
        type: doc.type as KycDocumentTypeT,
        status: doc.status as KycDocumentStatus,
        rejectionReason: doc.rejectionReason,
        createdAt: doc.createdAt.toISOString(),
        ...(opts.withViewUrls
          ? { viewUrl: await this.storage.createDownloadUrl(doc.storageKey) }
          : {}),
      })),
    );

    const mm = user.mobileMoneyAccounts[0] ?? null;
    return {
      status: user.kycStatus as KycStatus,
      rejectionReason:
        user.kycStatus === KycStatus.REJETE
          ? (user.kycDocuments.find((d) => d.rejectionReason)?.rejectionReason ?? null)
          : null,
      submittedAt: user.kycDocuments.at(-1)?.createdAt.toISOString() ?? null,
      documents,
      mobileMoney: mm
        ? {
            operator: mm.operator as MobileMoneyOperator,
            phone: mm.phone,
            accountName: mm.accountName,
            verifiedAt: mm.verifiedAt?.toISOString() ?? null,
          }
        : null,
    };
  }
}
