import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';

interface NormalizedError {
  statusCode: number;
  error: string;
  message: string;
  erreurs?: unknown;
  requestId?: string;
}

/**
 * Filtre d'exception global. Objectif sécurité : aucune réponse d'erreur ne doit
 * fuiter de détail interne (trace de pile, message Prisma, SQL). Toute erreur non
 * maîtrisée devient un 500 générique ; le détail complet part seulement dans les
 * logs, corrélé par `requestId`.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    // `pino-http` pose `req.id` (numérique par défaut) sur chaque requête.
    const req = ctx.getRequest<Request & { id?: string | number }>();
    const requestId = req.id != null ? String(req.id) : undefined;

    const normalized = this.normalize(exception);
    normalized.requestId = requestId;

    if (normalized.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${req.method} ${req.url} → ${normalized.statusCode} [${requestId ?? '-'}]`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(
        `${req.method} ${req.url} → ${normalized.statusCode} : ${normalized.message} [${requestId ?? '-'}]`,
      );
    }

    res.status(normalized.statusCode).json(normalized);
  }

  private normalize(exception: unknown): NormalizedError {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        return {
          statusCode: status,
          error: typeof record.error === 'string' ? record.error : HttpStatus[status] ?? 'Error',
          message: this.messageOf(record.message) ?? exception.message,
          erreurs: record.erreurs,
        };
      }
      return {
        statusCode: status,
        error: HttpStatus[status] ?? 'Error',
        message: typeof body === 'string' ? body : exception.message,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.fromPrisma(exception);
    }

    // Erreurs `http-errors` (body-parser, etc.) : elles portent un statut numérique.
    if (this.isHttpError(exception)) {
      const status = exception.status;
      return {
        statusCode: status,
        error: HttpStatus[status] ?? 'Error',
        message:
          status < HttpStatus.INTERNAL_SERVER_ERROR && exception.expose && exception.message
            ? exception.message
            : 'Requête invalide.',
      };
    }
    if (
      exception instanceof Prisma.PrismaClientValidationError ||
      exception instanceof Prisma.PrismaClientUnknownRequestError
    ) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'Requête invalide.',
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Une erreur interne est survenue. Réessayez plus tard.',
    };
  }

  private fromPrisma(error: Prisma.PrismaClientKnownRequestError): NormalizedError {
    switch (error.code) {
      case 'P2002':
        return {
          statusCode: HttpStatus.CONFLICT,
          error: 'Conflict',
          message: 'Cette ressource existe déjà.',
        };
      case 'P2025':
        return {
          statusCode: HttpStatus.NOT_FOUND,
          error: 'Not Found',
          message: 'Ressource introuvable.',
        };
      case 'P2003':
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          error: 'Bad Request',
          message: 'Référence invalide.',
        };
      default:
        return {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          error: 'Internal Server Error',
          message: 'Une erreur interne est survenue. Réessayez plus tard.',
        };
    }
  }

  private isHttpError(
    e: unknown,
  ): e is { status: number; expose?: boolean; message?: string } {
    return (
      typeof e === 'object' &&
      e !== null &&
      'status' in e &&
      typeof (e as { status: unknown }).status === 'number' &&
      (e as { status: number }).status >= 400 &&
      (e as { status: number }).status <= 599
    );
  }

  private messageOf(value: unknown): string | undefined {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.map(String).join(', ');
    return undefined;
  }
}
