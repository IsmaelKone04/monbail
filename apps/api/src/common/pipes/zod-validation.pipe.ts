import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { ZodError, type ZodSchema } from 'zod';

/**
 * Valide et normalise le corps / les paramètres d'une requête à partir d'un schéma
 * Zod partagé (`@monbail/domain`). En cas d'échec : 400 avec le détail par champ,
 * en français.
 *
 * Usage : `@Body(new ZodValidationPipe(registerSchema)) dto: RegisterInput`
 */
@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new BadRequestException(this.format(result.error));
  }

  private format(error: ZodError): Record<string, unknown> {
    return {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Requête invalide',
      erreurs: error.issues.map((issue) => ({
        champ: issue.path.join('.') || '(racine)',
        message: issue.message,
      })),
    };
  }
}
