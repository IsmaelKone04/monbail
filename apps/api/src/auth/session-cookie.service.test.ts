import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../config/config.module.js';
import {
  CSRF_COOKIE,
  CSRF_HEADER,
  REFRESH_COOKIE,
  SessionCookieService,
} from './session-cookie.service.js';

const config = {
  isProduction: false,
  get: (k: string) => (k === 'JWT_REFRESH_TTL' ? 2_592_000 : 'api'),
} as unknown as AppConfigService;

function resStub() {
  return { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };
}

function reqStub(cookies: Record<string, string> = {}, headers: Record<string, string> = {}) {
  return { cookies, headers } as unknown as Request;
}

describe('SessionCookieService', () => {
  let svc: SessionCookieService;

  beforeEach(() => {
    svc = new SessionCookieService(config);
  });

  it('pose le refresh token en cookie httpOnly SameSite=Strict sur /api/auth', () => {
    const res = resStub();
    svc.setRefresh(res, 'r'.repeat(40));
    expect(res.cookie).toHaveBeenCalledWith(
      REFRESH_COOKIE,
      'r'.repeat(40),
      expect.objectContaining({ httpOnly: true, sameSite: 'strict', path: '/api/auth' }),
    );
  });

  it('émet un jeton CSRF lisible (non httpOnly) et le renvoie', () => {
    const res = resStub();
    const token = svc.issueCsrf(res);
    expect(token).toHaveLength(43); // 32 octets base64url
    expect(res.cookie).toHaveBeenCalledWith(
      CSRF_COOKIE,
      token,
      expect.objectContaining({ httpOnly: false, sameSite: 'strict' }),
    );
  });

  it('verifyCsrf : vrai seulement si en-tête == cookie', () => {
    expect(svc.verifyCsrf(reqStub({ [CSRF_COOKIE]: 'abc' }, { [CSRF_HEADER]: 'abc' }))).toBe(true);
    expect(svc.verifyCsrf(reqStub({ [CSRF_COOKIE]: 'abc' }, { [CSRF_HEADER]: 'xyz' }))).toBe(false);
    expect(svc.verifyCsrf(reqStub({ [CSRF_COOKIE]: 'abc' }, {}))).toBe(false);
    expect(svc.verifyCsrf(reqStub({}, { [CSRF_HEADER]: 'abc' }))).toBe(false);
  });

  it('usesCookieAuth : vrai uniquement si le cookie de refresh est présent', () => {
    expect(svc.usesCookieAuth(reqStub({ [REFRESH_COOKIE]: 'r'.repeat(40) }))).toBe(true);
    expect(svc.usesCookieAuth(reqStub({}))).toBe(false);
  });

  it('readRefresh renvoie la valeur du cookie', () => {
    expect(svc.readRefresh(reqStub({ [REFRESH_COOKIE]: 'jeton' }))).toBe('jeton');
    expect(svc.readRefresh(reqStub({}))).toBeUndefined();
  });
});
