import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { ScoreEventReason as PrismaScoreReason } from '@prisma/client';
import {
  POIDS_SCORE,
  SCORE_REASON_LABEL,
  ScoreEventReason,
  badgesScore,
  calculerScore,
  detaillerScore,
  type ScoreDetailView,
  type ScoreEventLike,
} from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

const ANCIENNETE_CAP_MOIS = 12;

@Injectable()
export class ScoreService {
  private readonly logger = new Logger(ScoreService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  /**
   * Enregistre un fait de réputation puis recalcule le score. Idempotent sur
   * `(userId, factKey)` : rejouer le même fait n'a aucun effet.
   *
   * `delta` par défaut = poids du motif ; le passer explicitement pour
   * `ANCIENNETE` (× nombre de mois) ou `AJUSTEMENT_ADMIN`.
   */
  async record(
    userId: string,
    reason: ScoreEventReason,
    factKey: string,
    delta?: number,
    note?: string,
  ): Promise<void> {
    const value = delta ?? POIDS_SCORE[reason];
    try {
      const created = await this.prisma.scoreEvent.upsert({
        where: { userId_factKey: { userId, factKey } },
        create: { userId, reason: reason as PrismaScoreReason, delta: value, factKey, note },
        update: {},
        select: { createdAt: true, delta: true },
      });
      // upsert renvoie toujours une ligne ; on recalcule si c'est bien un ajout
      // (createdAt très récent) ou par sécurité systématiquement — peu coûteux.
      void created;
      await this.recompute(userId);
    } catch (e) {
      this.logger.warn(`ScoreEvent ${reason}/${factKey} non écrit : ${(e as Error).message}`);
    }
  }

  /** Recalcule et persiste `user.monbailScore` à partir du journal. */
  async recompute(userId: string): Promise<number> {
    const events = await this.prisma.scoreEvent.findMany({
      where: { userId },
      select: { reason: true, delta: true },
    });
    const score = calculerScore(events as ScoreEventLike[]);
    await this.prisma.user.update({
      where: { id: userId },
      data: { monbailScore: score, scoreUpdatedAt: new Date() },
    });
    return score;
  }

  async detail(userId: string): Promise<ScoreDetailView> {
    const [user, events] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { monbailScore: true, scoreUpdatedAt: true, kycStatus: true },
      }),
      this.prisma.scoreEvent.findMany({
        where: { userId },
        select: { reason: true, delta: true },
      }),
    ]);
    const d = detaillerScore(events as ScoreEventLike[]);
    const score = user?.monbailScore ?? d.score;
    const badges = [
      ...(user?.kycStatus === 'VERIFIE' ? ['IDENTITE_VERIFIEE'] : []),
      ...badgesScore(score),
    ];
    return {
      score,
      base: d.base,
      badges,
      lignes: d.lignes.map((l) => ({
        reason: l.reason,
        libelle: SCORE_REASON_LABEL[l.reason],
        contribution: l.contribution,
        occurrences: l.occurrences,
      })),
      calculeLe: user?.scoreUpdatedAt?.toISOString() ?? null,
    };
  }

  /**
   * Nuit : matérialise l'ancienneté (1 fait/mois, plafonné) et le KYC vérifié,
   * puis recalcule tous les scores. Les faits événementiels (transactions,
   * litiges, messages) sont écrits au fil de l'eau par les autres services.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM, { name: 'score-recompute' })
  async recomputeAll(): Promise<void> {
    if (!this.config.get('SCORE_RECOMPUTE_ENABLED')) return;
    const users = await this.prisma.user.findMany({
      select: { id: true, createdAt: true, kycStatus: true },
    });
    const now = Date.now();
    for (const u of users) {
      const mois = Math.min(
        ANCIENNETE_CAP_MOIS,
        Math.floor((now - u.createdAt.getTime()) / (30 * 86_400_000)),
      );
      for (let m = 1; m <= mois; m += 1) {
        await this.record(u.id, ScoreEventReason.ANCIENNETE, `anciennete:${m}`, POIDS_SCORE.ANCIENNETE);
      }
      if (u.kycStatus === 'VERIFIE') {
        await this.record(u.id, ScoreEventReason.KYC_VERIFIE, 'kyc-verifie');
      }
      await this.recompute(u.id);
    }
    this.logger.log(`monbail Score recalculé pour ${users.length} comptes`);
  }
}
