import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { HashingService } from '../crypto/hashing.service.js';

export interface AuditInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Journal d'audit immuable. Toute action sensible (auth, décision KYC, agrément,
 * transition de séquestre…) y est tracée. L'IP est pseudonymisée avant écriture.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly hashing: HashingService,
  ) {}

  async record(input: AuditInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          ipHash: this.hashing.pseudonymise(input.ip),
          userAgent: input.userAgent ?? null,
          metadata: input.metadata,
        },
      });
    } catch (error) {
      // Un échec de journalisation ne doit jamais faire échouer l'action métier.
      this.logger.error(`Échec d'écriture du journal d'audit (${input.action})`, error as Error);
    }
  }
}
