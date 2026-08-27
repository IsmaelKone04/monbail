import { describe, expect, it } from 'vitest';
import {
  budgetAssistantSchema,
  savedSearchSchema,
  savedSearchUpdateSchema,
  searchCriteriaSchema,
} from './search.js';
import { resumeCriteresRecherche } from '../labels.js';

describe('budgetAssistantSchema', () => {
  it('exige un budget dans les bornes de loyer', () => {
    expect(budgetAssistantSchema.safeParse({ budget: 5_000 }).success).toBe(false);
    expect(budgetAssistantSchema.safeParse({ budget: 120_000 }).success).toBe(true);
  });
  it('coerce les filtres passés en query string', () => {
    const parsed = budgetAssistantSchema.parse({
      budget: '120000',
      commune: 'COCODY',
      meuble: 'true',
      nombrePiecesMin: '2',
    });
    expect(parsed).toMatchObject({ budget: 120_000, meuble: true, nombrePiecesMin: 2 });
  });
});

describe('searchCriteriaSchema', () => {
  it('accepte un objet vide (aucun filtre)', () => {
    expect(searchCriteriaSchema.parse({})).toEqual({});
  });
  it('accepte un filtre vente avec prix maximum', () => {
    const parsed = searchCriteriaSchema.parse({
      transactionType: 'VENTE',
      categorie: 'TERRAIN',
      prixMax: '25000000',
    });
    expect(parsed).toEqual({
      transactionType: 'VENTE',
      categorie: 'TERRAIN',
      prixMax: 25_000_000,
    });
  });
});

describe('savedSearchSchema', () => {
  it('exige un label non vide', () => {
    expect(savedSearchSchema.safeParse({ label: '', criteres: {} }).success).toBe(false);
  });
  it('applique alertesActives = true par défaut', () => {
    const parsed = savedSearchSchema.parse({ label: 'Cocody 2 pièces', criteres: { commune: 'COCODY' } });
    expect(parsed.alertesActives).toBe(true);
  });
});

describe('savedSearchUpdateSchema', () => {
  it('rejette une mise à jour vide', () => {
    expect(savedSearchUpdateSchema.safeParse({}).success).toBe(false);
  });
  it('accepte la seule bascule des alertes', () => {
    expect(savedSearchUpdateSchema.parse({ alertesActives: false })).toEqual({ alertesActives: false });
  });
});

describe('resumeCriteresRecherche', () => {
  it('formatte un résumé lisible', () => {
    const r = resumeCriteresRecherche({
      type: 'DEUX_PIECES',
      commune: 'COCODY',
      quartier: 'Angré',
      meuble: true,
    });
    expect(r).toBe('2 pièces · à Cocody · Angré · meublé');
  });
  it('renvoie un libellé générique sans critère', () => {
    expect(resumeCriteresRecherche({})).toBe('Toutes les annonces');
  });
  it('préfixe la transaction et la catégorie', () => {
    const r = resumeCriteresRecherche({ transactionType: 'VENTE', categorie: 'TERRAIN', commune: 'BINGERVILLE' });
    expect(r).toBe('Vente · Terrain / parcelle · à Bingerville');
  });
});
