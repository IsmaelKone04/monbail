import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OrganisationStatus, type AuthTokens, type JwtPayload } from '@monbail/domain';
import type { KycStatus, UserRole } from '@monbail/domain';
import type { ClientInfo } from '../common/decorators/client-info.decorator.js';
import { HashingService } from '../common/crypto/hashing.service.js';
import { AppConfigService } from '../config/config.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface SessionUser {
  id: string;
  role: UserRole;
  kycStatus: KycStatus;
}

export interface IssuedSession {
  tokens: AuthTokens;
  organisationId: string | null;
}

/**
 * Émission et cycle de vie des jetons :
 *   - access token : JWT court (15 min) signé HS256 ;
 *   - refresh token : chaîne opaque aléatoire, stockée hachée, à usage unique
 *     (rotation à chaque rafraîchissement, détection de réutilisation).
 */
@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly hashing: HashingService,
  ) {}

  async issueSession(user: SessionUser, ctx: ClientInfo): Promise<IssuedSession> {
    const organisationId = await this.resolveOrganisationId(user.id);
    const accessToken = await this.signAccessToken(user, organisationId);

    const { token, hash } = this.hashing.generateOpaqueToken();
    const ttl = this.config.get('JWT_REFRESH_TTL');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        userAgent: ctx.userAgent ?? null,
        ipHash: this.hashing.pseudonymise(ctx.ip),
        expiresAt: new Date(Date.now() + ttl * 1000),
      },
    });

    return {
      tokens: {
        accessToken,
        refreshToken: token,
        accessTokenExpiresIn: this.config.get('JWT_ACCESS_TTL'),
      },
      organisationId,
    };
  }

  async rotate(refreshToken: string, ctx: ClientInfo): Promise<IssuedSession & { userId: string }> {
    const tokenHash = this.hashing.hashToken(refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!existing) throw new UnauthorizedException('Session invalide');

    if (existing.revokedAt) {
      // Un jeton révoqué qui resurgit = vol probable. On coupe toutes les sessions.
      await this.revokeAllForUser(existing.userId);
      throw new UnauthorizedException('Session révoquée — veuillez vous reconnecter');
    }
    if (existing.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Session expirée — veuillez vous reconnecter');
    }
    if (existing.user.isSuspended) {
      throw new ForbiddenException('Compte suspendu');
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    const issued = await this.issueSession(
      {
        id: existing.user.id,
        role: existing.user.role as UserRole,
        kycStatus: existing.user.kycStatus as KycStatus,
      },
      ctx,
    );
    return { ...issued, userId: existing.user.id };
  }

  async revoke(refreshToken: string): Promise<void> {
    const tokenHash = this.hashing.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Agence agréée à laquelle l'utilisateur est rattaché (membre), le cas échéant. */
  async resolveOrganisationId(userId: string): Promise<string | null> {
    const membership = await this.prisma.organisationMember.findFirst({
      where: { userId, organisation: { status: OrganisationStatus.AGREEE } },
      select: { organisationId: true },
    });
    return membership?.organisationId ?? null;
  }

  private signAccessToken(user: SessionUser, organisationId: string | null): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      role: user.role,
      kyc: user.kycStatus,
      ...(organisationId ? { org: organisationId } : {}),
    };
    return this.jwt.signAsync(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      expiresIn: this.config.get('JWT_ACCESS_TTL'),
    });
  }
}
