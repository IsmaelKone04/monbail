import { Injectable, Logger } from '@nestjs/common';
import {
  categorieDeType,
  construireSuggestion,
  mediane,
  type CelluleMarche,
  type SuggestionPrixQuery,
  type SuggestionPrixResponse,
} from '@monbail/domain';
import type { PropertyType } from '@prisma/client';
import { AppConfigService } from '../config/config.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BarometreService } from './barometre.service.js';

@Injectable()
export class PrixSuggereService {
  private readonly logger = new Logger(PrixSuggereService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly barometre: BarometreService,
  ) {}

  /**
   * Suggère un loyer / prix de vente pour un bien à partir du baromètre.
   * Priorité au quartier exact quand l'échantillon le permet, puis repli
   * progressif : (commune, type) → (commune, catégorie) → commune.
   */
  async suggerer(query: SuggestionPrixQuery): Promise<SuggestionPrixResponse> {
    const seuil = this.config.get('BAROMETER_MIN_SAMPLE');
    const indisponible = (motif: string): SuggestionPrixResponse => ({
      disponible: false,
      motif,
      seuilEchantillon: seuil,
      suggestion: null,
    });

    if (!this.config.get('PRICE_SUGGESTION_ENABLED')) {
      return indisponible('La suggestion de prix est désactivée.');
    }

    const category = categorieDeType(query.type);

    // L'agrégat peut être vide au premier appel (aucun recalcul encore lancé).
    if ((await this.prisma.barometreAgregat.count()) === 0) {
      await this.barometre
        .refresh()
        .catch((e) => this.logger.warn(`Recalcul à la volée en échec : ${(e as Error).message}`));
    }

    // 1. Quartier exact — synthèse à la volée sur MarketSample.
    let quartier: CelluleMarche | null = null;
    if (query.quartier) {
      const samples = await this.prisma.marketSample.findMany({
        where: {
          transactionType: query.transactionType,
          commune: query.commune,
          category,
          propertyType: query.type as PropertyType,
          quartier: { equals: query.quartier, mode: 'insensitive' },
        },
        select: { prixM2: true },
      });
      if (samples.length >= seuil) {
        quartier = {
          category,
          propertyType: query.type,
          echantillon: samples.length,
          prixM2Median: mediane(samples.map((s) => s.prixM2)),
        };
      }
    }

    // 2. Cellules d'agrégat de la commune (toutes catégories / types).
    const rows = await this.prisma.barometreAgregat.findMany({
      where: { transactionType: query.transactionType, commune: query.commune },
      select: { category: true, propertyType: true, echantillon: true, prixM2Median: true },
    });
    const cellulesCommune: CelluleMarche[] = rows.map((r) => ({
      category: r.category,
      propertyType: r.propertyType,
      echantillon: r.echantillon,
      prixM2Median: r.prixM2Median,
    }));

    const suggestion = construireSuggestion(
      {
        transactionType: query.transactionType,
        propertyType: query.type,
        category,
        surfaceM2: query.surfaceM2,
      },
      cellulesCommune,
      quartier,
    );

    if (!suggestion) {
      return indisponible(
        `Pas encore assez d'annonces comparables (${seuil} minimum) pour estimer ce bien.`,
      );
    }

    return {
      disponible: true,
      motif: null,
      seuilEchantillon: seuil,
      suggestion: {
        ...suggestion,
        transactionType: query.transactionType,
      },
    };
  }
}
