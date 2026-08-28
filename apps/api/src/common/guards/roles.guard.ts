import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@monbail/domain';
import type { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import type { RequestUser } from '../types/request-user.js';

/**
 * Contrôle d'accès par rôle. `ADMIN` a accès à toutes les routes protégées.
 * S'applique après `JwtAuthGuard`, donc `request.user` est toujours présent ici.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;

    const required = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const { user } = context.switchToHttp().getRequest<Request & { user?: RequestUser }>();
    if (!user) throw new ForbiddenException('Accès refusé');
    if (user.role === UserRole.ADMIN) return true;
    if (!required.includes(user.role)) {
      throw new ForbiddenException("Votre rôle ne permet pas d'accéder à cette ressource");
    }
    return true;
  }
}
