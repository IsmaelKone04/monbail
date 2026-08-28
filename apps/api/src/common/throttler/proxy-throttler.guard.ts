import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerException, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/**
 * Garde de limitation de débit adaptée au déploiement derrière un proxy inverse :
 *   - l'empreinte de l'appelant est l'IP réelle (`X-Forwarded-For` de confiance,
 *     `app.set('trust proxy', 1)` étant posé au démarrage) ;
 *   - message d'erreur en français ;
 *   - la sonde de santé et la documentation ne sont jamais limitées.
 */
@Injectable()
export class ProxyThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Request): Promise<string> {
    const forwarded = req.ips;
    if (Array.isArray(forwarded) && forwarded.length > 0 && forwarded[0]) {
      return forwarded[0];
    }
    return req.ip ?? 'inconnu';
  }

  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    // Ne s'applique qu'au transport HTTP (les WebSockets ont leur propre auth).
    if (context.getType() !== 'http') return true;

    const req = context.switchToHttp().getRequest<Request>();
    const path = req.path || req.url || '';
    if (path.includes('/health') || path.includes('/docs')) return true;
    return super.shouldSkip(context);
  }

  protected override async throwThrottlingException(): Promise<void> {
    throw new ThrottlerException('Trop de requêtes — réessayez dans un moment.');
  }
}
