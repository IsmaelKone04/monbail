import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function hostFor(method = 'GET', url = '/api/x', id: string | number | null = 'req-123') {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const req: Record<string, unknown> = { method, url };
  if (id !== null) req.id = id;
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => req,
    }),
  };
  return { host: host as never, status, json };
}

const filter = new AllExceptionsFilter();

describe('AllExceptionsFilter', () => {
  it('laisse passer une HttpException standard en ajoutant le requestId', () => {
    const { host, status, json } = hostFor();
    filter.catch(new ForbiddenException('Accès refusé'), host);
    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 403, message: 'Accès refusé', requestId: 'req-123' }),
    );
  });

  it('préserve le détail par champ du ZodValidationPipe', () => {
    const { host, json } = hostFor();
    filter.catch(
      new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Requête invalide',
        erreurs: [{ champ: 'phone', message: 'Numéro invalide' }],
      }),
      host,
    );
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ erreurs: [{ champ: 'phone', message: 'Numéro invalide' }] }),
    );
  });

  it('transforme une erreur inconnue en 500 générique sans fuite', () => {
    const { host, status, json } = hostFor();
    filter.catch(new Error('connect ECONNREFUSED 10.0.0.5:5432 at Socket._onError'), host);
    expect(status).toHaveBeenCalledWith(500);
    const payload = json.mock.calls[0][0];
    expect(payload.message).toBe('Une erreur interne est survenue. Réessayez plus tard.');
    expect(JSON.stringify(payload)).not.toContain('ECONNREFUSED');
  });

  it('mappe Prisma P2002 → 409 et P2025 → 404 sans exposer la colonne', () => {
    const { host: h1, status: s1, json: j1 } = hostFor();
    filter.catch(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed on the fields: (`phone`)', {
        code: 'P2002',
        clientVersion: '5.22.0',
      }),
      h1,
    );
    expect(s1).toHaveBeenCalledWith(409);
    expect(JSON.stringify(j1.mock.calls[0][0])).not.toContain('phone');

    const { host: h2, status: s2 } = hostFor();
    filter.catch(
      new Prisma.PrismaClientKnownRequestError('Record to update not found.', {
        code: 'P2025',
        clientVersion: '5.22.0',
      }),
      h2,
    );
    expect(s2).toHaveBeenCalledWith(404);
  });

  it('gère une erreur http-errors (413 PayloadTooLarge)', () => {
    const { host, status } = hostFor('POST', '/api/auth/login');
    filter.catch({ status: 413, expose: true, message: 'request entity too large' }, host);
    expect(status).toHaveBeenCalledWith(413);
  });

  it('reste cohérent quand la requête n’a pas de requestId', () => {
    const { host, json } = hostFor('GET', '/api/x', null);
    filter.catch(new NotFoundException('rien'), host);
    expect(json.mock.calls[0][0].requestId).toBeUndefined();
  });

  it('sérialise le requestId numérique de pino-http', () => {
    const { host, json } = hostFor('GET', '/api/x', 42);
    filter.catch(new NotFoundException('rien'), host);
    expect(json.mock.calls[0][0].requestId).toBe('42');
  });
});
