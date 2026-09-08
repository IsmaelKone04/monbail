import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type Redis from 'ioredis';
import type {
  ForgotPasswordInput,
  ResetPasswordInput,
  VerifyResetOtpInput,
} from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { HashingService } from '../common/crypto/hashing.service.js';
import type { ClientInfo } from '../common/decorators/client-info.decorator.js';
import { AppConfigService } from '../config/config.module.js';
import { MAIL_PROVIDER, type MailProvider } from '../messaging/mail/mail.provider.js';
import { SMS_PROVIDER, type SmsProvider } from '../messaging/sms/sms.provider.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { REDIS_CLIENT } from '../redis/redis.constants.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TokensService } from './tokens.service.js';

/**
 * Réinitialisation de mot de passe (« mot de passe oublié »).
 *
 * Principes :
 *   - **anti-énumération** : `demander()` ne révèle jamais si un compte existe
 *     (réponse identique, aucun code d'erreur différenciant) ;
 *   - **secrets hachés** : ni l'OTP ni le jeton du lien ne sont stockés en clair ;
 *   - **usage unique + TTL court + essais bornés** ;
 *   - **un seul jeton actif** par utilisateur : toute nouvelle demande invalide
 *     les précédentes ;
 *   - **rotation complète** après succès : le mot de passe change et toutes les
 *     sessions (refresh tokens) sont révoquées.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly otpTtl: number;
  private readonly linkTtl: number;
  private readonly maxAttempts: number;
  private readonly requestsPerHour: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly hashing: HashingService,
    private readonly tokens: TokensService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly config: AppConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Inject(MAIL_PROVIDER) private readonly mail: MailProvider,
  ) {
    this.otpTtl = config.get('PASSWORD_RESET_OTP_TTL_S');
    this.linkTtl = config.get('PASSWORD_RESET_LINK_TTL_S');
    this.maxAttempts = config.get('PASSWORD_RESET_MAX_ATTEMPTS');
    this.requestsPerHour = config.get('PASSWORD_RESET_REQUESTS_PER_HOUR');
  }

  /** Étape 1 — demande. Toujours silencieuse : renvoie `void` quoi qu'il arrive. */
  async demander(input: ForgotPasswordInput, ctx: ClientInfo): Promise<void> {
    if (await this.tropDeDemandes(input.identifiant)) {
      await this.audit.record({
        action: 'AUTH_PASSWORD_RESET_THROTTLED',
        entityType: 'User',
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      return;
    }

    const user = await this.prisma.user.findUnique({ where: { phone: input.identifiant } });
    await this.audit.record({
      actorId: user?.id ?? null,
      action: 'AUTH_PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user?.id ?? null,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { canal: input.canal, compteConnu: user != null },
    });
    if (!user || user.isSuspended) return;

    // Un seul jeton actif : on brûle les précédents.
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    const requestIpHash = this.hashing.pseudonymise(ctx.ip);

    if (input.canal === 'EMAIL') {
      if (!user.email) return; // choix e-mail mais pas d'adresse : rien, sans le dire
      const { token, hash } = this.hashing.generateOpaqueToken();
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          channel: 'EMAIL',
          resetTokenHash: hash,
          expiresAt: new Date(Date.now() + this.linkTtl * 1000),
          requestIpHash,
        },
      });
      await this.envoyerLienMail(user.email, token);
      return;
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        channel: 'SMS',
        otpHash: this.hashing.hashToken(code),
        expiresAt: new Date(Date.now() + this.otpTtl * 1000),
        requestIpHash,
      },
    });
    await this.envoyerCodeSms(user.phone, code);
  }

  /** Étape 2 (SMS) — vérifie l'OTP, délivre un jeton de réinitialisation à usage unique. */
  async verifierOtp(input: VerifyResetOtpInput, ctx: ClientInfo): Promise<{ resetToken: string }> {
    const generic = new BadRequestException('Code incorrect ou expiré. Redemandez un code.');
    const user = await this.prisma.user.findUnique({ where: { phone: input.identifiant } });
    if (!user) throw generic;

    const row = await this.prisma.passwordResetToken.findFirst({
      where: { userId: user.id, channel: 'SMS', consumedAt: null, otpVerifiedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!row || !row.otpHash || row.expiresAt.getTime() < Date.now()) throw generic;

    if (row.attempts >= this.maxAttempts) {
      await this.prisma.passwordResetToken.update({
        where: { id: row.id },
        data: { consumedAt: new Date() },
      });
      throw new BadRequestException('Trop d’essais sur ce code. Redemandez un nouveau code.');
    }

    const ok = this.hashing.safeEqualHex(this.hashing.hashToken(input.code), row.otpHash);
    if (!ok) {
      await this.prisma.passwordResetToken.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'AUTH_PASSWORD_RESET_OTP_FAILED',
        entityType: 'User',
        entityId: user.id,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      throw generic;
    }

    const { token, hash } = this.hashing.generateOpaqueToken();
    await this.prisma.passwordResetToken.update({
      where: { id: row.id },
      data: {
        otpVerifiedAt: new Date(),
        otpHash: null,
        resetTokenHash: hash,
        expiresAt: new Date(Date.now() + this.linkTtl * 1000),
      },
    });
    return { resetToken: token };
  }

  /** Étape finale — pose le nouveau mot de passe et coupe toutes les sessions. */
  async reinitialiser(input: ResetPasswordInput, ctx: ClientInfo): Promise<void> {
    const generic = new BadRequestException(
      'Lien ou code invalide ou expiré. Relancez la procédure « mot de passe oublié ».',
    );
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { resetTokenHash: this.hashing.hashToken(input.resetToken) },
      include: { user: true },
    });
    if (!row || row.consumedAt || row.expiresAt.getTime() < Date.now()) throw generic;
    if (row.channel === 'SMS' && !row.otpVerifiedAt) throw generic;
    if (row.user.isSuspended) {
      throw new ForbiddenException('Compte suspendu — contactez le support.');
    }

    const memeMotDePasse = await this.hashing.verifyPassword(
      row.user.passwordHash,
      input.password,
    );
    if (memeMotDePasse) {
      throw new BadRequestException('Choisissez un mot de passe différent de l’ancien.');
    }

    const passwordHash = await this.hashing.hashPassword(input.password);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({
        where: { id: row.id },
        data: { consumedAt: new Date() },
      }),
      this.prisma.passwordResetToken.updateMany({
        where: { userId: row.userId, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
    ]);
    await this.tokens.revokeAllForUser(row.userId);
    await this.audit.record({
      actorId: row.userId,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      entityType: 'User',
      entityId: row.userId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { canal: row.channel },
    });
    await this.notifications.push(row.userId, 'MOT_DE_PASSE_REINITIALISE', {}, 'IN_APP');
  }

  private async tropDeDemandes(identifiant: string): Promise<boolean> {
    const key = `pwreset:req:${this.hashing.pseudonymise(identifiant) ?? 'inconnu'}`;
    const n = await this.redis.incr(key);
    if (n === 1) await this.redis.expire(key, 3600);
    return n > this.requestsPerHour;
  }

  private async envoyerCodeSms(phone: string, code: string): Promise<void> {
    const minutes = Math.round(this.otpTtl / 60);
    try {
      await this.sms.send({
        to: phone,
        body: `monbail : votre code de réinitialisation est ${code}. Valable ${minutes} min. Ne le communiquez à personne.`,
      });
    } catch (error) {
      this.logger.error(`Échec d'envoi du SMS de réinitialisation : ${(error as Error).message}`);
      await this.audit.record({ action: 'AUTH_PASSWORD_RESET_SEND_FAILED', entityType: 'User' });
    }
  }

  private async envoyerLienMail(email: string, token: string): Promise<void> {
    const base = this.config.get('WEB_APP_URL').replace(/\/$/, '');
    const url = `${base}/mot-de-passe-oublie/reinitialiser?token=${encodeURIComponent(token)}`;
    const minutes = Math.round(this.linkTtl / 60);
    try {
      await this.mail.send({
        to: email,
        subject: 'Réinitialisation de votre mot de passe monbail',
        text: [
          'Vous avez demandé à réinitialiser votre mot de passe monbail.',
          '',
          `Ouvrez ce lien pour choisir un nouveau mot de passe (valable ${minutes} min) :`,
          url,
          '',
          "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.",
        ].join('\n'),
      });
    } catch (error) {
      this.logger.error(`Échec d'envoi de l'e-mail de réinitialisation : ${(error as Error).message}`);
      await this.audit.record({ action: 'AUTH_PASSWORD_RESET_SEND_FAILED', entityType: 'User' });
    }
  }
}
