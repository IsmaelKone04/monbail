import { describe, expect, it } from 'vitest';
import {
  arrondiCommercial,
  construireSuggestion,
  medianePonderee,
  positionnerPrix,
  type CelluleMarche,
} from './prix-suggere.js';

describe('arrondiCommercial', () => {
  it('palier de 5 000 sous 100 000', () => {
    expect(arrondiCommercial(93_400)).toBe(95_000);
  });
  it('palier de 25 000 entre 100 000 et 1 M', () => {
    expect(arrondiCommercial(312_000)).toBe(300_000);
  });
  it('palier de 100 000 entre 1 M et 10 M', () => {
    expect(arrondiCommercial(4_260_000)).toBe(4_300_000);
  });
  it('palier de 1 M entre 10 M et 100 M', () => {
    expect(arrondiCommercial(42_600_000)).toBe(43_000_000);
  });
  it('jamais en dessous d’un palier', () => {
    expect(arrondiCommercial(1_200)).toBe(5_000);
  });
  it('0 pour une valeur non valide', () => {
    expect(arrondiCommercial(0)).toBe(0);
    expect(arrondiCommercial(-10)).toBe(0);
    expect(arrondiCommercial(Number.NaN)).toBe(0);
  });
});

describe('medianePonderee', () => {
  it('pondère par l’échantillon', () => {
    const cellules: CelluleMarche[] = [
      { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 1, prixM2Median: 3000 },
      { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 50, prixM2Median: 6000 },
    ];
    expect(medianePonderee(cellules)).toBe(6000);
  });
  it('ignore les cellules vides', () => {
    const cellules: CelluleMarche[] = [
      { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 0, prixM2Median: 9999 },
      { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 4, prixM2Median: 5000 },
    ];
    expect(medianePonderee(cellules)).toBe(5000);
  });
  it('0 si rien d’exploitable', () => {
    expect(medianePonderee([])).toBe(0);
  });
});

describe('construireSuggestion', () => {
  const entree = {
    transactionType: 'LOCATION' as const,
    propertyType: 'STUDIO',
    category: 'HABITATION',
    surfaceM2: 40,
  };
  const cellules: CelluleMarche[] = [
    { category: 'HABITATION', propertyType: 'STUDIO', echantillon: 12, prixM2Median: 5000 },
    { category: 'HABITATION', propertyType: 'DEUX_PIECES', echantillon: 8, prixM2Median: 4000 },
    { category: 'COMMERCE', propertyType: 'MAGASIN', echantillon: 6, prixM2Median: 8000 },
  ];

  it('base COMMUNE_TYPE quand le type est couvert', () => {
    const s = construireSuggestion(entree, cellules);
    expect(s?.base).toBe('COMMUNE_TYPE');
    expect(s?.montantSuggere).toBe(arrondiCommercial(5000 * 40)); // 200 000
    expect(s?.echantillon).toBe(12);
    expect(s?.confiance).toBe('MOYENNE');
    expect(s?.fourchetteBasse).toBeLessThan(s!.montantSuggere);
    expect(s?.fourchetteHaute).toBeGreaterThan(s!.montantSuggere);
  });

  it('repli sur COMMUNE_CATEGORIE quand le type manque', () => {
    const s = construireSuggestion({ ...entree, propertyType: 'CINQ_PIECES_PLUS' }, cellules);
    expect(s?.base).toBe('COMMUNE_CATEGORIE');
    expect(s?.echantillon).toBe(20); // 12 + 8
  });

  it('repli sur COMMUNE quand la catégorie manque', () => {
    const s = construireSuggestion(
      { ...entree, category: 'TERRAIN', propertyType: 'TERRAIN_NU' },
      cellules,
    );
    expect(s?.base).toBe('COMMUNE');
    expect(s?.confiance).toBe('FAIBLE');
  });

  it('quartier prioritaire', () => {
    const s = construireSuggestion(entree, cellules, {
      category: 'HABITATION',
      propertyType: 'STUDIO',
      echantillon: 25,
      prixM2Median: 7000,
    });
    expect(s?.base).toBe('QUARTIER_TYPE');
    expect(s?.confiance).toBe('ELEVEE');
    expect(s?.montantSuggere).toBe(arrondiCommercial(7000 * 40));
  });

  it('null sans donnée', () => {
    expect(construireSuggestion(entree, [])).toBeNull();
  });

  it('null pour une surface nulle', () => {
    expect(construireSuggestion({ ...entree, surfaceM2: 0 }, cellules)).toBeNull();
  });
});

describe('positionnerPrix', () => {
  const suggestion = construireSuggestion(
    {
      transactionType: 'LOCATION' as const,
      propertyType: 'STUDIO',
      category: 'HABITATION',
      surfaceM2: 40,
    },
    [{ category: 'HABITATION', propertyType: 'STUDIO', echantillon: 12, prixM2Median: 5000 }],
  )!;

  it('cohérent dans la fourchette', () => {
    expect(positionnerPrix(suggestion.montantSuggere, suggestion).verdict).toBe('COHERENT');
  });
  it('sous le marché', () => {
    expect(positionnerPrix(suggestion.fourchetteBasse - 50_000, suggestion).verdict).toBe(
      'SOUS_MARCHE',
    );
  });
  it('au-dessus du marché', () => {
    expect(positionnerPrix(Math.round(suggestion.fourchetteHaute * 1.1), suggestion).verdict).toBe(
      'AU_DESSUS',
    );
  });
  it('très au-dessus du marché', () => {
    expect(positionnerPrix(suggestion.fourchetteHaute * 2, suggestion).verdict).toBe(
      'TRES_AU_DESSUS',
    );
  });
  it('écart en pourcentage', () => {
    expect(positionnerPrix(Math.round(suggestion.montantSuggere * 1.2), suggestion).ecartPct).toBe(
      20,
    );
  });
});
