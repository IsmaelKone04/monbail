import { Injectable, Logger } from '@nestjs/common';
import type { Commune, PropertyType, TransactionType } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { HashingService } from '../common/crypto/hashing.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface SearchEventInput {
  criteria: Prisma.InputJsonValue;
  transactionType?: TransactionType | null;
  commune?: Commune | null;
  propertyType?: PropertyType | null;
  budgetCible?: number | null;
  resultCount: number;
}

type Ctx = { ip: string | null; userAgent: string | null };

/**
 * Alimentation du Data Lake `analytics` (append-only, sans PII).
 * Voir docs/SOUVERAINETE-DONNEES.md : les identifiants de session sont hachés
 * avec une graine qui tourne chaque jour, donc non ré-identifiables.
 */
@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly hashing: HashingService,
  ) {}

  /** Hash de session non ré-identifiable : (jour UTC + IP + user-agent). */
  private sessionHash(ctx: Ctx): string {
    const jour = new Date().toISOString().slice(0, 10);
    return (
      this.hashing.pseudonymise(`${jour}|${ctx.ip ?? 'anon'}|${ctx.userAgent ?? 'na'}`) ?? 'anon'
    );
  }

  /** Enregistre un événement de recherche. N'échoue jamais l'appel métier. */
  recordSearchEvent(input: SearchEventInput, ctx: Ctx): void {
    void this.prisma.searchEvent
      .create({
        data: {
          sessionHash: this.sessionHash(ctx),
          transactionType: input.transactionType ?? null,
          commune: input.commune ?? null,
          propertyType: input.propertyType ?? null,
          budgetCible: input.budgetCible ?? null,
          criteria: input.criteria,
          resultCount: input.resultCount,
          heureLocale: new Date().getUTCHours(), // Abidjan = UTC+0, sans heure d'été
        },
      })
      .catch((e) =>
        this.logger.warn(`SearchEvent non écrit : ${(e as Error).message}`),
      );
  }
}
