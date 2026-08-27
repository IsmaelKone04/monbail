import { describe, expect, it } from 'vitest';
import { createListingSchema, identifiantBien, updateListingSchema } from './listing.js';

const base = {
  titre: 'Studio propre à Cocody Angré',
  description: 'Studio calme avec eau et électricité individuelles, proche du carrefour.',
  type: 'STUDIO' as const,
  commune: 'COCODY' as const,
  quartier: 'Angré',
  adresseDeclaree: 'Îlot 12 lot 8, après la pharmacie Saint-Jean',
  geo: { lat: 5.397, lng: -3.983 },
  surfaceM2: 24,
  nombrePieces: 1,
  meuble: true,
  loyerMensuel: 120_000,
  avanceDemandee: 240_000,
  cautionDemandee: 240_000,
  indivision: false,
  photos: ['annonces/u/1.jpg', 'annonces/u/2.jpg', 'annonces/u/3.jpg'],
};

describe('identifiantBien', () => {
  it('normalise en majuscules sans séparateurs', () => {
    expect(identifiantBien.parse('cie-cocody 00 12/3')).toBe('CIECOCODY00123');
  });
});

describe('createListingSchema', () => {
  it('accepte une annonce avec un compteur CIE', () => {
    const r = createListingSchema.safeParse({ ...base, compteurCie: 'CIE-COCODY-000123' });
    expect(r.success).toBe(true);
  });

  it('refuse une annonce sans aucun rattachement ni zone non desservie', () => {
    const r = createListingSchema.safeParse(base);
    expect(r.success).toBe(false);
  });

  it('accepte une annonce en quartier non desservi sans compteur', () => {
    const r = createListingSchema.safeParse({ ...base, zoneNonDesservie: true });
    expect(r.success).toBe(true);
  });

  it('refuse une avance supérieure à 2 mois de loyer (loi 2019-576)', () => {
    const r = createListingSchema.safeParse({
      ...base,
      compteurCie: 'CIE1',
      avanceDemandee: 360_000,
    });
    expect(r.success).toBe(false);
  });

  it('refuse une caution supérieure à 2 mois de loyer', () => {
    const r = createListingSchema.safeParse({
      ...base,
      compteurCie: 'CIE1',
      cautionDemandee: 400_000,
    });
    expect(r.success).toBe(false);
  });

  it('exige au moins 3 photos', () => {
    const r = createListingSchema.safeParse({
      ...base,
      compteurCie: 'CIE1',
      photos: ['a', 'b'],
    });
    expect(r.success).toBe(false);
  });
});

describe('updateListingSchema', () => {
  it('refuse une mise à jour vide', () => {
    expect(updateListingSchema.safeParse({}).success).toBe(false);
  });

  it('accepte un changement de loyer conforme', () => {
    expect(updateListingSchema.safeParse({ loyerMensuel: 130_000 }).success).toBe(true);
  });
});
