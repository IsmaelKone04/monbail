import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { KycStatus, UserRole } from '@monbail/domain';
import type { Request } from 'express';
import { REQUIRE_KYC_KEY } from '../decorators/require-kyc.decorator.js';
import type { RequestUser } from '../types/request-user.js';

/** Bloque les routes `@RequireKyc()` tant que l'identité n'est pas vérifiée. */
@Injectable()
export class KycVerifiedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;

    const required = this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_KYC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const { user } = context.switchToHttp().getRequest<Request & { user?: RequestUser }>();
    if (!user) throw new ForbiddenException('Accès refusé');
    if (user.role === UserRole.ADMIN) return true;
    if (user.kycStatus !== KycStatus.VERIFIE) {
      throw new ForbiddenException(
        'Vérification d’identité (KYC) requise pour cette action. Rendez-vous sur « Mon compte › Vérification ».',
      );
    }
    return true;
  }
}
