import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  KycStatus,
  OrganisationStatus,
  badgesScore,
  type Account,
  type PublicUser,
  type UpdateProfileInput,
} from '@monbail/domain';
import type { KycStatus as KycStatusT, UserRole } from '@monbail/domain';
import type { Prisma, User } from '@prisma/client';
import { AuditService } from '../common/audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TokensService } from '../auth/tokens.service.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
    private readonly audit: AuditService,
  ) {}

  async getAccount(userId: string): Promise<Account> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        mobileMoneyAccounts: { orderBy: { createdAt: 'desc' }, take: 1 },
        kycDocuments: { orderBy: { createdAt: 'desc' }, take: 1, select: { rejectionReason: true } },
      },
    });
    if (!user) throw new NotFoundException('Compte introuvable');

    const organisationId = await this.tokens.resolveOrganisationId(userId);
    const mm = user.mobileMoneyAccounts[0] ?? null;

    return {
      id: user.id,
      phone: user.phone,
      fullName: user.fullName,
      email: user.email,
      role: user.role as UserRole,
      kycStatus: user.kycStatus as KycStatusT,
      kycRejectionReason:
        user.kycStatus === KycStatus.REJETE ? (user.kycDocuments[0]?.rejectionReason ?? null) : null,
      organisationId,
      monbailScore: user.monbailScore,
      memberSince: user.createdAt.toISOString(),
      mobileMoneyVerified: mm?.verifiedAt != null,
      badges: await this.badges(user, organisationId),
    };
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<Account> {
    if (input.email) {
      const taken = await this.prisma.user.findFirst({
        where: { email: input.email, id: { not: userId } },
        select: { id: true },
      });
      if (taken) throw new ConflictException('Cette adresse e-mail est déjà utilisée');
    }
    const data: Prisma.UserUpdateInput = {};
    if (input.fullName !== undefined) data.fullName = input.fullName;
    if (input.email !== undefined) data.email = input.email;

    await this.prisma.user.update({ where: { id: userId }, data });
    await this.audit.record({
      actorId: userId,
      action: 'PROFILE_UPDATED',
      entityType: 'User',
      entityId: userId,
      metadata: { champs: Object.keys(data) },
    });
    return this.getAccount(userId);
  }

  async getPublicProfile(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    const organisationId = await this.tokens.resolveOrganisationId(userId);
    return {
      id: user.id,
      fullName: user.fullName,
      role: user.role as UserRole,
      kycStatus: user.kycStatus as KycStatusT,
      memberSince: user.createdAt.toISOString(),
      monbailScore: user.monbailScore,
      badges: await this.badges(user, organisationId),
    };
  }

  private async badges(user: User, organisationId: string | null): Promise<string[]> {
    const badges: string[] = [];
    if (user.kycStatus === KycStatus.VERIFIE) badges.push('IDENTITE_VERIFIEE');
    if (organisationId) {
      const org = await this.prisma.organisation.findUnique({
        where: { id: organisationId },
        select: { status: true },
      });
      if (org?.status === OrganisationStatus.AGREEE) badges.push('AGENCE_AGREEE');
    }
    for (const b of badgesScore(user.monbailScore)) badges.push(b);
    return badges;
  }
}
