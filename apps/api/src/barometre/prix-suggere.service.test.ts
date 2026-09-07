import { describe, expect, it, vi } from 'vitest';
import { PrixSuggereService } from './prix-suggere.service.js';

type AgregatRow = {
  category: string;
  propertyType: string;
  echantillon: number;
  prixM2Median: number;
};

function makeService(opts: {
  agregats?: AgregatRow[];
  quartierSamples?: number[];
  seuil?: number;
  enabled?: boolean;
}) {
  const agregats = opts.agregats ?? [];
  const prisma = {
    barometreAgregat: {
      count: vi.fn(async () => agregats.length),
      findMany: vi.fn(async () => agregats),
    },
    marketSample: {
      findMany: vi.fn(async () => (opts.quartierSamples ?? []).map((prixM2) => ({ prixM2 }))),
    },
  };
  const config = {
    get: vi.fn((k: string) => {
      if (k === 'BAROMETER_MIN_SAMPLE') return opts.seuil ?? 5;
      if (k === 'PRICE_SUGGESTION_ENABLED') return opts.enabled ?? true;
      return undefined;
    }),
  };
  const barometre = { refresh: vi.fn(async () => 0) };
  const service = new PrixSuggereService(prisma as never, config as never, barometre as never);
  return { service, prisma, barometre };
}

const baseQuery = {
  transactionType: 'LOCATION' as const,
  type: 'STUDIO' as const,
  commune: 'COCODY' as const,
  surfaceM2: 40,
};

describe('PrixSuggereService', () => {
  it('suggère un montant à partir de la cellule (commune, type)', async () => {
    const { service } = makeService({
      agregats: [
        { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 12, prixM2Median: 5000 },
      ],
    });
    const res = await service.suggerer(baseQuery);
    expect(res.disponible).toBe(true);
    expect(res.suggestion?.base).toBe('COMMUNE_TYPE');
    expect(res.suggestion?.montantSuggere).toBe(200_000);
    expect(res.suggestion?.transactionType).toBe('LOCATION');
  });

  it('privilégie le quartier quand l’échantillon atteint le seuil', async () => {
    const { service } = makeService({
      agregats: [
        { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 30, prixM2Median: 5000 },
      ],
      quartierSamples: [7000, 7200, 6800, 7100, 6900],
      seuil: 5,
    });
    const res = await service.suggerer({ ...baseQuery, quartier: 'Angré' });
    expect(res.suggestion?.base).toBe('QUARTIER_TYPE');
    expect(res.suggestion?.montantSuggere).toBe(275_000); // médiane 7000 × 40, arrondi commercial
  });

  it('ignore le quartier sous le seuil et retombe sur la commune', async () => {
    const { service } = makeService({
      agregats: [
        { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 12, prixM2Median: 5000 },
      ],
      quartierSamples: [9000, 9500],
      seuil: 5,
    });
    const res = await service.suggerer({ ...baseQuery, quartier: 'Riviera' });
    expect(res.suggestion?.base).toBe('COMMUNE_TYPE');
  });

  it('indisponible quand aucune donnée', async () => {
    const { service } = makeService({ agregats: [] });
    const res = await service.suggerer(baseQuery);
    expect(res.disponible).toBe(false);
    expect(res.suggestion).toBeNull();
    expect(res.motif).toContain('assez');
  });

  it('indisponible quand la fonction est désactivée', async () => {
    const { service, prisma } = makeService({ enabled: false });
    const res = await service.suggerer(baseQuery);
    expect(res.disponible).toBe(false);
    expect(prisma.barometreAgregat.findMany).not.toHaveBeenCalled();
  });
});
