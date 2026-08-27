import { describe, expect, it } from 'vitest';
import { agregerMarche, mediane, moyenne } from './barometre.js';

describe('mediane', () => {
  it('série impaire', () => {
    expect(mediane([3, 1, 2])).toBe(2);
  });
  it('série paire = moyenne des deux centraux', () => {
    expect(mediane([1, 2, 3, 4])).toBe(2.5);
  });
  it('série vide', () => {
    expect(mediane([])).toBe(0);
  });
});

describe('moyenne', () => {
  it('calcule la moyenne', () => {
    expect(moyenne([10, 20, 30])).toBe(20);
  });
});

describe('agregerMarche', () => {
  const ech = [
    { prixM2: 5000, montant: 120_000 },
    { prixM2: 4000, montant: 90_000 },
    { prixM2: 6000, montant: 150_000 },
  ];

  it('renvoie null sous le seuil', () => {
    expect(agregerMarche(ech, 5)).toBeNull();
  });

  it('agrège au-dessus du seuil', () => {
    const r = agregerMarche(ech, 3);
    expect(r).toEqual({
      echantillon: 3,
      prixM2Median: 5000,
      prixM2Moyen: 5000,
      montantMedian: 120_000,
      montantMin: 90_000,
      montantMax: 150_000,
    });
  });
});
