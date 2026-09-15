import { describe, expect, it } from 'vitest';
import {
  categorieDeType,
  locationVenteApplicable,
  meubleApplicable,
  plafondsLegauxApplicables,
  regleDeType,
  typesDeCategorie,
} from './catalogue.js';

describe('categorieDeType', () => {
  it('classe chaque type dans sa famille', () => {
    expect(categorieDeType('STUDIO')).toBe('HABITATION');
    expect(categorieDeType('COUR_COMMUNE')).toBe('HABITATION');
    expect(categorieDeType('TERRAIN_AGRICOLE')).toBe('TERRAIN');
    expect(categorieDeType('MAGASIN')).toBe('COMMERCE');
  });
});

describe('typesDeCategorie', () => {
  it('liste les types d’une famille', () => {
    expect(typesDeCategorie('TERRAIN')).toEqual(['TERRAIN_NU', 'TERRAIN_AGRICOLE']);
    expect(typesDeCategorie('COMMERCE')).toContain('ENTREPOT');
  });
});

describe('regleDeType', () => {
  it('exige les pièces pour un logement, pas pour un terrain', () => {
    expect(regleDeType('APPARTEMENT').piecesRequises).toBe(true);
    expect(regleDeType('TERRAIN_NU').piecesRequises).toBe(false);
  });
});

describe('meubleApplicable', () => {
  it('seulement pour la location d’un logement', () => {
    expect(meubleApplicable('LOCATION', 'STUDIO')).toBe(true);
    expect(meubleApplicable('VENTE', 'STUDIO')).toBe(false);
    expect(meubleApplicable('LOCATION', 'MAGASIN')).toBe(false);
    expect(meubleApplicable('LOCATION', 'TERRAIN_NU')).toBe(false);
  });
});

describe('plafondsLegauxApplicables', () => {
  it('vise le bail d’habitation, pas la vente ni le commerce', () => {
    expect(plafondsLegauxApplicables('LOCATION', 'DEUX_PIECES')).toBe(true);
    expect(plafondsLegauxApplicables('LOCATION', 'MAGASIN')).toBe(false);
    expect(plafondsLegauxApplicables('VENTE', 'MAISON')).toBe(false);
  });

  it('s’applique aussi à la location-vente d’un logement (mêmes colonnes avance/caution)', () => {
    expect(plafondsLegauxApplicables('LOCATION_VENTE', 'MAISON')).toBe(true);
    expect(plafondsLegauxApplicables('LOCATION_VENTE', 'MAGASIN')).toBe(false);
  });
});

describe('locationVenteApplicable', () => {
  it('ne concerne qu’un logement, comme la vente dont elle partage l’issue', () => {
    expect(locationVenteApplicable('MAISON')).toBe(true);
    expect(locationVenteApplicable('TERRAIN_NU')).toBe(false);
    expect(locationVenteApplicable('MAGASIN')).toBe(false);
  });
});
