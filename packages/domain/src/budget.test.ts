import { describe, expect, it } from 'vitest';
import {
  budgetRange,
  classerLoyer,
  conseilSolvabilite,
  loyerSoutenable,
  repartirParBudget,
  suggererColocation,
} from './budget.js';

describe('budgetRange', () => {
  it('applique ± 10 % autour du budget cible', () => {
    expect(budgetRange(100_000)).toEqual({ min: 90_000, cible: 100_000, max: 110_000 });
  });
  it('gère un budget nul', () => {
    expect(budgetRange(0)).toEqual({ min: 0, cible: 0, max: 0 });
  });
});

describe('classerLoyer', () => {
  it('classe un loyer sous le budget comme EXACT', () => {
    expect(classerLoyer(85_000, 100_000)).toBe('EXACT');
    expect(classerLoyer(100_000, 100_000)).toBe('EXACT');
  });
  it('classe un loyer dans les +10 % comme APPROCHANT', () => {
    expect(classerLoyer(108_000, 100_000)).toBe('APPROCHANT');
  });
  it('classe un loyer au-delà de +10 % comme HORS_BUDGET', () => {
    expect(classerLoyer(120_000, 100_000)).toBe('HORS_BUDGET');
  });
});

describe('repartirParBudget', () => {
  it('sépare et trie exactes puis approchantes', () => {
    const res = repartirParBudget(
      [
        { id: 'a', loyer: 95_000 },
        { id: 'b', loyer: 70_000 },
        { id: 'c', loyer: 108_000 },
        { id: 'd', loyer: 200_000 },
      ],
      100_000,
    );
    expect(res.correspondancesExactes.map((l) => l.id)).toEqual(['a', 'b']);
    expect(res.correspondancesApprochantes.map((l) => l.id)).toEqual(['c']);
  });
});

describe('loyerSoutenable', () => {
  it('applique la règle du tiers', () => {
    expect(loyerSoutenable(300_000)).toBe(100_000);
  });
});

describe('suggererColocation', () => {
  it('suggère la colocation si le budget est nettement sous le loyer médian', () => {
    expect(suggererColocation({ revenuMensuel: 180_000, loyerMedianZone: 120_000 })).toBe(true);
  });
  it('ne suggère pas si le budget couvre la zone', () => {
    expect(suggererColocation({ revenuMensuel: 600_000, loyerMedianZone: 150_000 })).toBe(false);
  });
});

describe('conseilSolvabilite', () => {
  it('recommande la colocation quand le loyer médian dépasse le budget solo', () => {
    const c = conseilSolvabilite({ revenuMensuel: 180_000, loyerMedianZone: 120_000 });
    expect(c.loyerSoutenableSeul).toBe(60_000);
    expect(c.colocationSuggeree).toBe(true);
    expect(c.budgetParTaille).toEqual([60_000, 120_000, 180_000]);
    expect(c.message).toContain('colocation');
  });
  it('valide une location seule quand le budget couvre la zone', () => {
    const c = conseilSolvabilite({ revenuMensuel: 600_000, loyerMedianZone: 150_000 });
    expect(c.colocationSuggeree).toBe(false);
    expect(c.message).toContain('location seule');
  });
  it('gère l’absence de données de zone', () => {
    const c = conseilSolvabilite({ revenuMensuel: 300_000 });
    expect(c.loyerMedianZone).toBe(0);
    expect(c.colocationSuggeree).toBe(false);
  });
});
