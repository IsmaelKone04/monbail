import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { UserRole } from '@monbail/domain';
import type { Request } from 'express';
import type { RequestUser } from '../types/request-user.js';

/**
 * Interdit à un compte **administrateur** d'agir comme partie à une transaction
 * (séquestre, offre de vente) ou d'initier une conversation (correction C1 —
 * séparation des pouvoirs : l'admin modère, valide les KYC et arbitre les
 * litiges, il ne doit pas pouvoir s'auto-arbitrer). Un admin qui veut aussi
 * utiliser le marché se crée un compte distinct.
 *
 * S'applique par `@UseGuards(NonAdminGuard)` sur les routes concernées, après
 * `JwtAuthGuard` (donc `request.user` est présent).
 */
@Injectable()
export class NonAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const { user } = context.switchToHttp().getRequest<Request & { user?: RequestUser }>();
    if (user?.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Un compte administrateur ne peut pas effectuer de transaction ni contacter un bailleur. Utilisez un compte usager distinct.',
      );
    }
    return true;
  }
}
