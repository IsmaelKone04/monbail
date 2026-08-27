import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import {
  COMMUNE_LABEL,
  type Barometre,
  type BarometreCommune,
  type BarometreLigne,
  type BarometreQuery,
} from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Ligne brute renvoyée par l'agrégation SQL sur MarketSample. */
interface RawAgregat {
  transactionType: 'LOCATION' | 'VENTE';
  commune: string;
  category: 'HABITATION' | 'TERRAIN' | 'COMMERCE';
  propertyType: string;
  echantillon: number;
  prixM2Median: number;
  prixM2Moyen: number;
  montantMedian: number;
  montantMin: number;
  montantMax: number;
}

@Injectable()
export class BarometreService {
  private readonly logger = new Logger(BarometreService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  /** Recalcul quotidien de l'agrégat à 3 h du matin (heure du serveur = Abidjan). */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'barometre-refresh' })
  async refreshCron(): Promise<void> {
    if (!this.config.get('BAROMETER_REFRESH_ENABLED')) return;
    try {
      const n = await this.refresh();
      this.logger.log(`Baromètre recalculé : ${n} cellule(s).`);
    } catch (e) {
      this.logger.error(`Recalcul du baromètre en échec : ${(e as Error).message}`);
    }
  }

  /**
   * Recalcule intégralement l'agrégat à partir de MarketSample. Ne conserve que
   * les cellules dont l'échantillon atteint le seuil (BAROMETER_MIN_SAMPLE).
   * Renvoie le nombre de cellules retenues.
   */
  async refresh(): Promise<number> {
    const seuil = this.config.get('BAROMETER_MIN_SAMPLE');
    const rows = await this.prisma.$queryRaw<RawAgregat[]>(Prisma.sql`
      SELECT
        "transactionType"::text AS "transactionType",
        "commune"::text AS "commune",
        "category"::text AS "category",
        "propertyType"::text AS "propertyType",
        COUNT(*)::int AS "echantillon",
        percentile_cont(0.5) WITHIN GROUP (ORDER BY "prixM2")::float8 AS "prixM2Median",
        AVG("prixM2")::float8 AS "prixM2Moyen",
        percentile_cont(0.5) WITHIN GROUP (ORDER BY "montant")::float8 AS "montantMedian",
        MIN("montant")::int AS "montantMin",
        MAX("montant")::int AS "montantMax"
      FROM "public"."MarketSample"
      GROUP BY "transactionType", "commune", "category", "propertyType"
      HAVING COUNT(*) >= ${seuil}
    `);

    const data = rows.map((r) => ({
      transactionType: r.transactionType as RawAgregat['transactionType'],
      commune: r.commune as string,
      category: r.category as RawAgregat['category'],
      propertyType: r.propertyType as string,
      echantillon: Number(r.echantillon),
      prixM2Median: Math.round(Number(r.prixM2Median) * 100) / 100,
      prixM2Moyen: Math.round(Number(r.prixM2Moyen) * 100) / 100,
      montantMedian: Math.round(Number(r.montantMedian)),
      montantMin: Number(r.montantMin),
      montantMax: Number(r.montantMax),
    })) as Prisma.BarometreAgregatCreateManyInput[];

    await this.prisma.$transaction([
      this.prisma.barometreAgregat.deleteMany({}),
      ...(data.length > 0
        ? [this.prisma.barometreAgregat.createMany({ data })]
        : []),
    ]);

    return data.length;
  }

  /** Consultation publique du baromètre. Recalcule si l'agrégat est vide. */
  async consulter(query: BarometreQuery): Promise<Barometre> {
    const seuil = this.config.get('BAROMETER_MIN_SAMPLE');

    let total = await this.prisma.barometreAgregat.count();
    if (total === 0) {
      await this.refresh().catch((e) =>
        this.logger.warn(`Recalcul à la volée du baromètre en échec : ${(e as Error).message}`),
      );
      total = await this.prisma.barometreAgregat.count();
    }

    const where: Prisma.BarometreAgregatWhereInput = {
      transactionType: query.transactionType,
    };
    if (query.commune) where.commune = query.commune;
    if (query.categorie) where.category = query.categorie;

    const rows = await this.prisma.barometreAgregat.findMany({
      where,
      orderBy: [{ commune: 'asc' }, { propertyType: 'asc' }],
    });

    const lignes: BarometreLigne[] = rows.map((r) => ({
      commune: r.commune,
      categorie: r.category,
      propertyType: r.propertyType,
      echantillon: r.echantillon,
      prixM2Median: r.prixM2Median,
      prixM2Moyen: r.prixM2Moyen,
      montantMedian: r.montantMedian,
      montantMin: r.montantMin,
      montantMax: r.montantMax,
    }));

    // Synthèse par commune : pondération par l'échantillon de chaque cellule.
    const parCommune = new Map<string, { poids: number; prixM2: number[]; montants: number[] }>();
    for (const r of rows) {
      const acc = parCommune.get(r.commune) ?? { poids: 0, prixM2: [], montants: [] };
      acc.poids += r.echantillon;
      for (let i = 0; i < r.echantillon; i += 1) {
        acc.prixM2.push(r.prixM2Median);
        acc.montants.push(r.montantMedian);
      }
      parCommune.set(r.commune, acc);
    }
    const communes: BarometreCommune[] = [...parCommune.entries()]
      .map(([commune, acc]) => ({
        commune: commune as BarometreCommune['commune'],
        echantillon: acc.poids,
        prixM2Median:
          Math.round(
            (acc.prixM2.reduce((s, v) => s + v, 0) / Math.max(1, acc.prixM2.length)) * 100,
          ) / 100,
        montantMedian: Math.round(
          acc.montants.reduce((s, v) => s + v, 0) / Math.max(1, acc.montants.length),
        ),
      }))
      .sort((a, b) => COMMUNE_LABEL[a.commune].localeCompare(COMMUNE_LABEL[b.commune]));

    const calcule = rows[0]?.calculeLe ?? null;

    return {
      transactionType: query.transactionType,
      seuilEchantillon: seuil,
      calculeLe: calcule ? calcule.toISOString() : null,
      communes,
      lignes,
    };
  }
}
