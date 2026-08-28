import { Injectable } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { AppConfigService } from '../config/config.module.js';

export const REFRESH_COOKIE = 'mb_rt';
export const CSRF_COOKIE = 'mb_csrf';
export const CSRF_HEADER = 'x-csrf-token';

/**
 * Gestion des cookies de session pour le client web :
 *   - `mb_rt` : jeton de rafraîchissement, **httpOnly** (invisible au JS, donc
 *     hors de portée d'une injection XSS), `SameSite=Strict`, `Secure` en prod,
 *     limité au chemin `/api/<prefix>/auth` ;
 *   - `mb_csrf` : jeton anti-CSRF en double soumission, lisible par le JS pour
 *     être renvoyé dans l'en-tête `X-CSRF-Token`.
 *
 * Les clients mobile / API continuent d'utiliser le jeton dans le corps JSON et
 * ne sont pas concernés par ces cookies.
 */
@Injectable()
export class SessionCookieService {
  private readonly secure: boolean;
  private readonly refreshMaxAgeMs: number;
  private readonly authPath: string;

  constructor(config: AppConfigService) {
    this.secure = config.isProduction;
    this.refreshMaxAgeMs = config.get('JWT_REFRESH_TTL') * 1000;
    this.authPath = `/${config.get('API_GLOBAL_PREFIX')}/auth`;
  }

  setRefresh(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'strict',
      path: this.authPath,
      maxAge: this.refreshMaxAgeMs,
    });
  }

  clearRefresh(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'strict',
      path: this.authPath,
    });
  }

  readRefresh(req: Request): string | undefined {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    return cookies?.[REFRESH_COOKIE];
  }

  /** Émet un nouveau jeton anti-CSRF et le pose en cookie lisible. */
  issueCsrf(res: Response): string {
    const token = randomBytes(32).toString('base64url');
    res.cookie(CSRF_COOKIE, token, {
      httpOnly: false,
      secure: this.secure,
      sameSite: 'strict',
      path: '/',
      maxAge: this.refreshMaxAgeMs,
    });
    return token;
  }

  /**
   * Vérifie la double soumission : l'en-tête `X-CSRF-Token` doit être présent et
   * strictement égal au cookie `mb_csrf`. Comparaison à temps constant.
   */
  verifyCsrf(req: Request): boolean {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const cookieToken = cookies?.[CSRF_COOKIE];
    const headerRaw = req.headers[CSRF_HEADER];
    const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
    if (!cookieToken || !headerToken) return false;
    const a = Buffer.from(cookieToken);
    const b = Buffer.from(headerToken);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Le client s'authentifie-t-il via le cookie de session (donc soumis à CSRF) ? */
  usesCookieAuth(req: Request): boolean {
    return this.readRefresh(req) !== undefined;
  }
}
