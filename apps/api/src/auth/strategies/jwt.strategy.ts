import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { JwtPayload, KycStatus, UserRole } from '@monbail/domain';
import { AppConfigService } from '../../config/config.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { RequestUser } from '../../common/types/request-user.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: AppConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<RequestUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, kycStatus: true, isSuspended: true },
    });
    if (!user || user.isSuspended) {
      throw new UnauthorizedException('Compte indisponible');
    }
    return {
      id: user.id,
      role: user.role as UserRole,
      kycStatus: user.kycStatus as KycStatus,
      organisationId: payload.org ?? null,
    };
  }
}
