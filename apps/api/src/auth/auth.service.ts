import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { KycStatus, UserRole } from '@monbail/domain';
import type {
  AuthSession,
  AuthTokens,
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
} from '@monbail/domain';
import type { ClientInfo } from '../common/decorators/client-info.decorator.js';
import { AuditService } from '../common/audit/audit.service.js';
import { HashingService } from '../common/crypto/hashing.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toAuthUser } from './auth.util.js';
import { LoginAttemptService } from './login-attempt.service.js';
import { TokensService } from './tokens.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hashing: HashingService,
    private readonly tokens: TokensService,
    private readonly audit: AuditService,
    private readonly loginAttempts: LoginAttemptService,
  ) {}

  async register(input: RegisterInput, ctx: ClientInfo): Promise<AuthSession> {
    const existing = await this.prisma.user.findUnique({ where: { phone: input.phone } });
    if (existing) {
      throw new ConflictException('Un compte existe déjà avec ce numéro de téléphone');
    }
    if (input.email) {
      const emailTaken = await this.prisma.user.findUnique({ where: { email: input.email } });
      if (emailTaken) throw new ConflictException('Cette adresse e-mail est déjà utilisée');
    }

    const passwordHash = await this.hashing.hashPassword(input.password);
    const user = await this.prisma.user.create({
      data: {
        phone: input.phone,
        passwordHash,
        fullName: input.fullName,
        email: input.email ?? null,
        role: input.role === UserRole.PROPRIETAIRE ? UserRole.PROPRIETAIRE : UserRole.LOCATAIRE,
        kycStatus: KycStatus.NON_VERIFIE,
        signupIpHash: this.hashing.pseudonymise(ctx.ip),
        lastSeenAt: new Date(),
      },
    });

    await this.audit.record({
      actorId: user.id,
      action: 'AUTH_REGISTER',
      entityType: 'User',
      entityId: user.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { role: user.role },
    });

    const issued = await this.tokens.issueSession(user, ctx);
    return { user: toAuthUser(user, issued.organisationId), tokens: issued.tokens };
  }

  async login(input: LoginInput, ctx: ClientInfo): Promise<AuthSession> {
    await this.loginAttempts.assertNotLocked(input.phone, ctx.ip);

    const user = await this.prisma.user.findUnique({ where: { phone: input.phone } });
    const passwordOk =
      user !== null && (await this.hashing.verifyPassword(user.passwordHash, input.password));

    if (!user || !passwordOk) {
      await this.loginAttempts.recordFailure(input.phone, ctx.ip);
      await this.audit.record({
        actorId: user?.id ?? null,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user?.id ?? null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      throw new UnauthorizedException('Numéro de téléphone ou mot de passe incorrect');
    }

    if (user.isSuspended) {
      throw new ForbiddenException(
        `Compte suspendu${user.suspensionReason ? ` : ${user.suspensionReason}` : ''}`,
      );
    }

    await this.loginAttempts.reset(input.phone, ctx.ip);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastSeenAt: new Date() },
    });

    const issued = await this.tokens.issueSession(user, ctx);
    await this.audit.record({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    return { user: toAuthUser(user, issued.organisationId), tokens: issued.tokens };
  }

  async refresh(refreshToken: string, ctx: ClientInfo): Promise<AuthTokens> {
    const { tokens } = await this.tokens.rotate(refreshToken, ctx);
    return tokens;
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revoke(refreshToken);
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const currentOk = await this.hashing.verifyPassword(user.passwordHash, input.currentPassword);
    if (!currentOk) throw new BadRequestException('Mot de passe actuel incorrect');

    const passwordHash = await this.hashing.hashPassword(input.newPassword);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.tokens.revokeAllForUser(userId);
    await this.audit.record({
      actorId: userId,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: userId,
    });
  }
}
