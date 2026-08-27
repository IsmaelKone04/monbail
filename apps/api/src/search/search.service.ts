import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Prisma, SavedSearch } from '@prisma/client';
import {
  BUDGET_ASSISTANT_MAX_RESULTS,
  SAVED_SEARCH_ALERT_WINDOW_DAYS,
  budgetRange,
  conseilSolvabilite,
  repartirParBudget,
  resumeCriteresRecherche,
  type AffordabilityInput,
  type AffordabilityResult,
  type BudgetAssistantInput,
  type BudgetAssistantResult,
  type ListingSummary,
  type SavedSearchInput,
  type SavedSearchResults,
  type SavedSearchUpdateInput,
  type SavedSearchView,
  type SearchCriteria,
} from '@monbail/domain';
import { AnalyticsService } from '../analytics/analytics.service.js';
import { AppConfigService } from '../config/config.module.js';
import { ListingsService } from '../listings/listings.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Ctx = { ip: string | null; userAgent: string | null };

/** Échantillon minimal de loyers observés avant d'exposer une médiane de zone. */
const MEDIAN_MIN_SAMPLE = 3;

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly listings: ListingsService,
    private readonly analytics: AnalyticsService,
    private readonly notifications: NotificationsService,
    private readonly config: AppConfigService,
  ) {}

  /** Balayage périodique des recherches sauvegardées pour déclencher les alertes. */
  @Cron(CronExpression.EVERY_5_MINUTES, { name: 'saved-search-alerts' })
  async alertesCron(): Promise<void> {
    if (!this.config.get('SAVED_SEARCH_ALERTS_ENABLED')) return;
    try {
      const r = await this.runAlerts();
      if (r.notifications > 0) {
        this.logger.log(
          `Alertes : ${r.notifications} notification(s), ${r.nouveauxResultats} nouveau(x) résultat(s)`,
        );
      }
    } catch (e) {
      this.logger.error(`Balayage des alertes en échec : ${(e as Error).message}`);
    }
  }

  // ── Assistant budget ──────────────────────────────────────────────────────

  async assistantBudget(input: BudgetAssistantInput, ctx: Ctx): Promise<BudgetAssistantResult> {
    const fourchette = budgetRange(input.budget);
    // L'assistant budget raisonne sur la location résidentielle mensuelle.
    const where = this.listings.publicWhere(
      { ...input, budget: input.budget, transactionType: 'LOCATION' },
      'plafond',
    );
    const summaries = await this.listings.publicSummaries(where, {
      take: BUDGET_ASSISTANT_MAX_RESULTS * 4,
      orderBy: { loyerMensuel: 'desc' },
    });

    const { correspondancesExactes, correspondancesApprochantes } = repartirParBudget(
      summaries
        .filter((s) => s.loyerMensuel != null)
        .map((s) => ({ ...s, loyer: s.loyerMensuel as number })),
      input.budget,
    );
    const strip = (l: ListingSummary & { loyer: number }): ListingSummary => {
      const { loyer: _loyer, ...rest } = l;
      return rest;
    };

    const result: BudgetAssistantResult = {
      fourchette,
      exactes: correspondancesExactes.slice(0, BUDGET_ASSISTANT_MAX_RESULTS).map(strip),
      approchantes: correspondancesApprochantes.slice(0, BUDGET_ASSISTANT_MAX_RESULTS).map(strip),
      totalExactes: correspondancesExactes.length,
      totalApprochantes: correspondancesApprochantes.length,
    };

    this.analytics.recordSearchEvent(
      {
        criteria: this.criteriaJson({ ...input, transactionType: 'LOCATION' }),
        transactionType: 'LOCATION',
        commune: input.commune ?? null,
        propertyType: input.type ?? null,
        budgetCible: input.budget,
        resultCount: result.totalExactes + result.totalApprochantes,
      },
      ctx,
    );

    return result;
  }

  // ── Assistant solvabilité (règle du tiers + colocation) ────────────────────

  async soutenabilite(input: AffordabilityInput, ctx: Ctx): Promise<AffordabilityResult> {
    const sampleWhere: Prisma.MarketSampleWhereInput = { transactionType: 'LOCATION' };
    if (input.commune) sampleWhere.commune = input.commune;
    if (input.type) sampleWhere.propertyType = input.type;

    const echantillon = await this.prisma.marketSample.findMany({
      where: sampleWhere,
      select: { montant: true },
      orderBy: { montant: 'asc' },
      take: 500,
    });
    const median =
      echantillon.length >= MEDIAN_MIN_SAMPLE
        ? echantillon[Math.floor((echantillon.length - 1) / 2)]!.montant
        : 0;

    const conseil = conseilSolvabilite({
      revenuMensuel: input.revenuMensuel,
      loyerMedianZone: median,
    });

    const exemples = await this.listings.publicSummaries(
      this.listings.publicWhere(
        {
          transactionType: 'LOCATION',
          commune: input.commune,
          type: input.type,
          budget: conseil.loyerSoutenableSeul,
        },
        conseil.loyerSoutenableSeul > 0 ? 'plafond' : 'ignore',
      ),
      { take: 6, orderBy: { loyerMensuel: 'desc' } },
    );

    this.analytics.recordSearchEvent(
      {
        criteria: { revenuMensuel: input.revenuMensuel, commune: input.commune ?? null, type: input.type ?? null },
        transactionType: 'LOCATION',
        commune: input.commune ?? null,
        propertyType: input.type ?? null,
        budgetCible: conseil.loyerSoutenableSeul,
        resultCount: exemples.length,
      },
      ctx,
    );

    return {
      revenuMensuel: input.revenuMensuel,
      loyerSoutenableSeul: conseil.loyerSoutenableSeul,
      ratio: conseil.ratio,
      loyerMedianZone: median,
      echantillonZone: echantillon.length,
      colocationSuggeree: conseil.colocationSuggeree,
      budgetParTaille: conseil.budgetParTaille,
      message: conseil.message,
      exemples,
    };
  }

  // ── Recherches sauvegardées ───────────────────────────────────────────────

  async listSaved(userId: string): Promise<SavedSearchView[]> {
    const rows = await this.prisma.savedSearch.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { hits: { where: { seenAt: null } } } } },
    });
    return rows.map((r) => this.toView(r, r._count.hits));
  }

  async createSaved(userId: string, input: SavedSearchInput): Promise<SavedSearchView> {
    const count = await this.prisma.savedSearch.count({ where: { userId } });
    if (count >= 20) {
      throw new ConflictException('Limite de 20 recherches sauvegardées atteinte');
    }
    const created = await this.prisma.savedSearch.create({
      data: {
        userId,
        label: input.label,
        criteria: this.criteriaJson(input.criteres),
        alertEnabled: input.alertesActives,
      },
    });
    return this.toView(created, 0);
  }

  async updateSaved(
    userId: string,
    id: string,
    input: SavedSearchUpdateInput,
  ): Promise<SavedSearchView> {
    await this.ownedSavedOrThrow(userId, id);
    const updated = await this.prisma.savedSearch.update({
      where: { id },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.alertesActives !== undefined ? { alertEnabled: input.alertesActives } : {}),
      },
      include: { _count: { select: { hits: { where: { seenAt: null } } } } },
    });
    return this.toView(updated, updated._count.hits);
  }

  async deleteSaved(userId: string, id: string): Promise<void> {
    await this.ownedSavedOrThrow(userId, id);
    await this.prisma.savedSearch.delete({ where: { id } });
  }

  /** Résultats frais d'une recherche sauvegardée ; marque ses alertes comme vues. */
  async savedResults(userId: string, id: string): Promise<SavedSearchResults> {
    const saved = await this.ownedSavedOrThrow(userId, id);
    const criteres = this.parseCriteria(saved.criteria);
    const items = await this.listings.publicSummaries(this.listings.publicWhere(criteres, 'bande'), {
      take: 60,
      orderBy: { publishedAt: 'desc' },
    });
    await this.prisma.savedSearchHit.updateMany({
      where: { savedSearchId: id, seenAt: null },
      data: { seenAt: new Date() },
    });
    return { recherche: this.toView(saved, 0), items };
  }

  // ── Alertes (cron + déclenchement manuel admin) ───────────────────────────

  async runAlerts(): Promise<{ recherches: number; nouveauxResultats: number; notifications: number }> {
    const searches = await this.prisma.savedSearch.findMany({ where: { alertEnabled: true } });
    const depuis = new Date(Date.now() - SAVED_SEARCH_ALERT_WINDOW_DAYS * 86_400_000);

    let nouveauxResultats = 0;
    let notifications = 0;

    for (const search of searches) {
      try {
        const criteres = this.parseCriteria(search.criteria);
        const where = this.listings.publicWhere(criteres, 'bande');
        const matches = await this.prisma.listing.findMany({
          where: { ...where, publishedAt: { gte: depuis } },
          select: { id: true },
          take: 50,
        });
        if (matches.length === 0) {
          await this.prisma.savedSearch.update({
            where: { id: search.id },
            data: { lastCheckedAt: new Date() },
          });
          continue;
        }

        const known = await this.prisma.savedSearchHit.findMany({
          where: { savedSearchId: search.id, listingId: { in: matches.map((m) => m.id) } },
          select: { listingId: true },
        });
        const knownSet = new Set(known.map((k) => k.listingId));
        const fresh = matches.filter((m) => !knownSet.has(m.id));

        if (fresh.length > 0) {
          await this.prisma.savedSearchHit.createMany({
            data: fresh.map((m) => ({ savedSearchId: search.id, listingId: m.id })),
            skipDuplicates: true,
          });
          await this.notifications.push(search.userId, 'RECHERCHE_ALERTE', {
            rechercheId: search.id,
            recherche: search.label || resumeCriteresRecherche(criteres),
            nombre: fresh.length,
          });
          await this.prisma.savedSearchHit.updateMany({
            where: { savedSearchId: search.id, listingId: { in: fresh.map((m) => m.id) }, notifiedAt: null },
            data: { notifiedAt: new Date() },
          });
          nouveauxResultats += fresh.length;
          notifications += 1;
        }

        await this.prisma.savedSearch.update({
          where: { id: search.id },
          data: { lastCheckedAt: new Date() },
        });
      } catch (e) {
        this.logger.warn(`Alerte ${search.id} ignorée : ${(e as Error).message}`);
      }
    }

    return { recherches: searches.length, nouveauxResultats, notifications };
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private async ownedSavedOrThrow(userId: string, id: string): Promise<SavedSearch> {
    const saved = await this.prisma.savedSearch.findUnique({ where: { id } });
    if (!saved || saved.userId !== userId) {
      throw new NotFoundException('Recherche sauvegardée introuvable');
    }
    return saved;
  }

  private criteriaJson(criteres: SearchCriteria | Record<string, unknown>): Prisma.InputJsonValue {
    return JSON.parse(JSON.stringify(criteres)) as Prisma.InputJsonValue;
  }

  private parseCriteria(raw: Prisma.JsonValue): SearchCriteria {
    return (raw && typeof raw === 'object' ? raw : {}) as SearchCriteria;
  }

  private toView(row: SavedSearch, nouveauxResultats: number): SavedSearchView {
    return {
      id: row.id,
      label: row.label,
      criteres: this.parseCriteria(row.criteria),
      alertesActives: row.alertEnabled,
      creeLe: row.createdAt.toISOString(),
      derniereVerification: row.lastCheckedAt?.toISOString() ?? null,
      nouveauxResultats,
    };
  }
}
