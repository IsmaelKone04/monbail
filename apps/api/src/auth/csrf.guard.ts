import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { SessionCookieService } from './session-cookie.service.js';

/**
 * Protège les routes qui s'appuient sur le cookie de session (`/auth/refresh`,
 * `/auth/logout`) contre les requêtes forgées inter-sites. Ne s'applique **que**
 * lorsque la requête utilise effectivement le cookie ; les appels mobile / API
 * (jeton dans le corps, pas de cookie) passent sans contrainte supplémentaire.
 *
 * `SameSite=Strict` sur le cookie est la première barrière ; ce contrôle en
 * double soumission est la ceinture de sécurité.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly cookies: SessionCookieService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (!this.cookies.usesCookieAuth(req)) return true;
    if (this.cookies.verifyCsrf(req)) return true;
    throw new ForbiddenException('Jeton anti-CSRF absent ou invalide');
  }
}
