import { describe, expect, it } from 'vitest';
import {
  arrondiService,
  estimerService,
  normaliserEtages,
  tailleLogement,
} from './services.js';

describe('tailleLogement', () => {
  it('petit logement : studio', () => {
    expect(tailleLogement(30, 1)).toBe('PETIT');
  });
  it('moyen : 3 pièces de 60 m²', () => {
    expect(tailleLogement(60, 3)).toBe('MOYEN');
  });
  it('retient le critère le plus contraignant (surface vs pièces)', () => {
    expect(tailleLogement(120, 3)).toBe('GRAND'); // 120 m² pèse plus que 3 pièces
    expect(tailleLogement(40, 5)).toBe('GRAND'); // 5 pièces pèsent plus que 40 m²
  });
  it('très grand : villa', () => {
    expect(tailleLogement(200, 4)).toBe('TRES_GRAND');
    expect(tailleLogement(40, 6)).toBe('TRES_GRAND');
  });
});

describe('arrondiService', () => {
  it('arrondit au multiple de 5 000 le plus proche', () => {
    expect(arrondiService(13_000)).toBe(15_000);
    expect(arrondiService(12_000)).toBe(10_000);
    expect(arrondiService(54_000)).toBe(55_000);
  });
  it('applique le plancher', () => {
    expect(arrondiService(0)).toBe(10_000);
    expect(arrondiService(-500)).toBe(10_000);
    expect(arrondiService(3_000)).toBe(10_000);
  });
});

describe('normaliserEtages', () => {
  it('borne et tronque', () => {
    expect(normaliserEtages(undefined)).toBe(0);
    expect(normaliserEtages(-3)).toBe(0);
    expect(normaliserEtages(2.7)).toBe(2);
    expect(normaliserEtages(20)).toBe(8);
  });
});

describe('estimerService — ménage', () => {
  it('ménage simple d’un studio', () => {
    const r = estimerService({ type: 'MENAGE', surfaceM2: 30, nombrePieces: 1 });
    expect(r.taille).toBe('PETIT');
    expect(r.montantEstime).toBe(20_000);
    expect(r.fourchetteBasse).toBeLessThan(r.montantEstime);
    expect(r.fourchetteHaute).toBeGreaterThan(r.montantEstime);
    expect(r.hypotheses).toHaveLength(1);
  });
  it('ménage approfondi + vitres sur un 3 pièces', () => {
    const r = estimerService({
      type: 'MENAGE',
      surfaceM2: 60,
      nombrePieces: 3,
      menageApprofondi: true,
      vitres: true,
    });
    // 35 000 × 1,4 + 5 000 = 54 000 → arrondi 55 000
    expect(r.montantEstime).toBe(55_000);
    expect(r.hypotheses).toHaveLength(3);
  });
});

describe('estimerService — déménagement', () => {
  it('déménagement local sans option', () => {
    const r = estimerService({ type: 'DEMENAGEMENT', surfaceM2: 30, nombrePieces: 1 });
    expect(r.montantEstime).toBe(45_000);
    expect(r.hypotheses).toHaveLength(1);
  });
  it('grand logement, hors commune, étages et emballage', () => {
    const r = estimerService({
      type: 'DEMENAGEMENT',
      surfaceM2: 120,
      nombrePieces: 3,
      distance: 'GRAND_ABIDJAN',
      etagesSansAscenseur: 2,
      emballage: true,
    });
    // (160 000 × 1,25 + 16 000) × 1,2 = 259 200 → arrondi 260 000
    expect(r.montantEstime).toBe(260_000);
    expect(r.hypotheses).toHaveLength(3);
  });
});

describe('estimerService — déterminisme', () => {
  it('mêmes entrées → même sortie', () => {
    const entree = {
      type: 'DEMENAGEMENT' as const,
      surfaceM2: 85,
      nombrePieces: 3,
      distance: 'INTERIEUR_PAYS' as const,
      etagesSansAscenseur: 3,
    };
    expect(estimerService(entree)).toEqual(estimerService(entree));
  });
});
