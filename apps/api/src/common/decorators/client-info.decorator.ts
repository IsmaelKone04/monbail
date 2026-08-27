import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

/** Extrait l'IP (en tenant compte du proxy) et le User-Agent de la requête. */
export const ClientInfoParam = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ClientInfo => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const forwarded = request.headers['x-forwarded-for'];
    const ip =
      (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined) ??
      request.ip ??
      request.socket?.remoteAddress ??
      null;
    const ua = request.headers['user-agent'];
    return { ip: ip ?? null, userAgent: typeof ua === 'string' ? ua : null };
  },
);
