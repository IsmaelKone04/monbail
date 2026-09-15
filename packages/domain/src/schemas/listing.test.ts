import { describe, expect, it } from 'vitest';
import { createListingSchema, identifiantBien, updateListingSchema } from './listing.js';

const base = {
  titre: 'Studio propre à Cocody Angré',
  description: 'Studio calme avec eau et électricité individuelles, proche du carrefour.',
  transactionType: 'LOCATION' as const,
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

const venteTerrain = {
  titre: 'Terrain nu 500 m² à Bingerville',
  description: 'Parcelle viabilisée, lotissement approuvé, lettre d’attribution disponible.',
  transactionType: 'VENTE' as const,
  type: 'TERRAIN_NU' as const,
  commune: 'BINGERVILLE' as const,
  quartier: 'Akandjé',
  adresseDeclaree: 'Lotissement SICOGI extension, îlot 7 lot 12',
  geo: { lat: 5.35, lng: -3.9 },
  surfaceM2: 500,
  indivision: false,
  prixVente: 25_000_000,
  referenceFonciere: 'LOT12ILOT7SICOGI',
  photos: ['annonces/u/1.jpg', 'annonces/u/2.jpg', 'annonces/u/3.jpg'],
};

describe('identifiantBien', () => {
  it('normalise en majuscules sans séparateurs', () => {
    expect(identifiantBien.parse('cie-cocody 00 12/3')).toBe('CIECOCODY00123');
  });
});

describe('createListingSchema — location habitation', () => {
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

  it('refuse un loyer manquant', () => {
    const { loyerMensuel: _l, ...sansLoyer } = base;
    const r = createListingSchema.safeParse({ ...sansLoyer, compteurCie: 'CIE1' });
    expect(r.success).toBe(false);
  });
});

describe('createListingSchema — vente', () => {
  it('accepte une vente de terrain avec référence foncière', () => {
    const r = createListingSchema.safeParse(venteTerrain);
    expect(r.success).toBe(true);
  });

  it('refuse une vente sans référence foncière', () => {
    const { referenceFonciere: _r, ...sansRef } = venteTerrain;
    const r = createListingSchema.safeParse({ ...sansRef, zoneNonDesservie: true });
    expect(r.success).toBe(false);
  });

  it('refuse une vente sans prix', () => {
    const { prixVente: _p, ...sansPrix } = venteTerrain;
    const r = createListingSchema.safeParse(sansPrix);
    expect(r.success).toBe(false);
  });

  it('refuse un loyer sur une annonce de vente', () => {
    const r = createListingSchema.safeParse({ ...venteTerrain, loyerMensuel: 120_000 });
    expect(r.success).toBe(false);
  });

  it('refuse le meublé sur une vente de maison', () => {
    const r = createListingSchema.safeParse({
      ...venteTerrain,
      type: 'MAISON',
      surfaceM2: 140,
      nombrePieces: 5,
      meuble: true,
    });
    expect(r.success).toBe(false);
  });

  it('n’applique pas le plafond 2019-576 au bail commercial', () => {
    const r = createListingSchema.safeParse({
      titre: 'Magasin en location à Adjamé Roxy',
      description: 'Local commercial de 30 m² sur rue passante, rideau métallique, eau et courant.',
      transactionType: 'LOCATION',
      type: 'MAGASIN',
      commune: 'ADJAME',
      quartier: 'Roxy',
      adresseDeclaree: 'Avenue 13, immeuble en face du marché',
      geo: { lat: 5.36, lng: -4.02 },
      surfaceM2: 30,
      loyerMensuel: 200_000,
      avanceDemandee: 1_200_000,
      cautionDemandee: 600_000,
      indivision: false,
      referenceFonciere: 'BAILADJAMEROXY13',
      photos: ['a', 'b', 'c'],
    });
    expect(r.success).toBe(true);
  });
});

const locationVente = {
  titre: 'Maison 4 pièces à Cocody Riviera, option d’achat',
  description: 'Maison familiale proposée en bail avec option d’achat, quartier calme et sécurisé.',
  transactionType: 'LOCATION_VENTE' as const,
  type: 'MAISON' as const,
  commune: 'COCODY' as const,
  quartier: 'Riviera',
  adresseDeclaree: 'Rue des Jardins, lot 45',
  geo: { lat: 5.36, lng: -3.96 },
  surfaceM2: 140,
  nombrePieces: 4,
  meuble: false,
  loyerMensuel: 350_000,
  avanceDemandee: 700_000,
  cautionDemandee: 700_000,
  indivision: false,
  referenceFonciere: 'ACDCOCODYRIVIERA45',
  prixConvenu: 45_000_000,
  partAchatPourcentage: 30,
  dureeOptionMois: 36,
  photos: ['annonces/u/1.jpg', 'annonces/u/2.jpg', 'annonces/u/3.jpg'],
};

describe('createListingSchema — location-vente', () => {
  it('accepte une location-vente complète', () => {
    const r = createListingSchema.safeParse(locationVente);
    expect(r.success).toBe(true);
  });

  it('refuse une location-vente sans référence foncière', () => {
    const { referenceFonciere: _r, ...sansRef } = locationVente;
    const r = createListingSchema.safeParse(sansRef);
    expect(r.success).toBe(false);
  });

  it('refuse une location-vente sans prix convenu, part ou durée d’option', () => {
    const { prixConvenu: _p, ...sansPrix } = locationVente;
    expect(createListingSchema.safeParse(sansPrix).success).toBe(false);
    const { partAchatPourcentage: _pa, ...sansPart } = locationVente;
    expect(createListingSchema.safeParse(sansPart).success).toBe(false);
    const { dureeOptionMois: _d, ...sansDuree } = locationVente;
    expect(createListingSchema.safeParse(sansDuree).success).toBe(false);
  });

  it('refuse un prix de vente sur une location-vente', () => {
    const r = createListingSchema.safeParse({ ...locationVente, prixVente: 45_000_000 });
    expect(r.success).toBe(false);
  });

  it('applique le plafond loi 2019-576 à l’avance et la caution', () => {
    const r = createListingSchema.safeParse({ ...locationVente, avanceDemandee: 1_400_000 });
    expect(r.success).toBe(false);
  });

  it('ne s’applique qu’à un logement (habitation)', () => {
    const r = createListingSchema.safeParse({
      ...locationVente,
      type: 'MAGASIN',
      surfaceM2: 30,
      nombrePieces: undefined,
    });
    expect(r.success).toBe(false);
  });
});

const courteDuree = {
  titre: 'Studio meublé courte durée à Marcory Zone 4',
  description: 'Studio climatisé, wifi, cuisine équipée, à deux pas des restaurants de la Zone 4.',
  transactionType: 'COURTE_DUREE' as const,
  type: 'STUDIO' as const,
  commune: 'MARCORY' as const,
  quartier: 'Zone 4',
  adresseDeclaree: 'Rue Paul Langevin, résidence Les Palmes, appt 3',
  geo: { lat: 5.29, lng: -3.99 },
  surfaceM2: 28,
  nombrePieces: 1,
  meuble: true,
  indivision: false,
  compteurCie: 'CIE-M4-77',
  photos: ['annonces/u/1.jpg', 'annonces/u/2.jpg', 'annonces/u/3.jpg'],
  courteDuree: {
    tarifJournee: 25_000,
    capaciteVoyageurs: 2,
    politiqueAnnulation: 'MODEREE' as const,
  },
};

describe('createListingSchema — meublé courte durée', () => {
  it('accepte une annonce courte durée complète', () => {
    const r = createListingSchema.safeParse(courteDuree);
    expect(r.success).toBe(true);
  });

  it('refuse une annonce courte durée sans le bloc de conditions', () => {
    const { courteDuree: _c, ...sansBloc } = courteDuree;
    expect(createListingSchema.safeParse(sansBloc).success).toBe(false);
  });

  it('refuse un loyer mensuel sur une annonce courte durée', () => {
    const r = createListingSchema.safeParse({ ...courteDuree, loyerMensuel: 120_000 });
    expect(r.success).toBe(false);
  });

  it('refuse la courte durée sur un terrain', () => {
    const r = createListingSchema.safeParse({
      ...courteDuree,
      type: 'TERRAIN_NU',
      surfaceM2: 400,
      nombrePieces: undefined,
    });
    expect(r.success).toBe(false);
  });

  it('refuse le bloc de conditions sur une location classique', () => {
    const r = createListingSchema.safeParse({
      ...base,
      compteurCie: 'CIE1',
      courteDuree: { tarifJournee: 25_000, capaciteVoyageurs: 2 },
    });
    expect(r.success).toBe(false);
  });

  it('refuse une remise séjour prolongé sans seuil', () => {
    const r = createListingSchema.safeParse({
      ...courteDuree,
      courteDuree: {
        tarifJournee: 25_000,
        capaciteVoyageurs: 2,
        sejourProlongeRemisePct: 20,
      },
    });
    expect(r.success).toBe(false);
  });
});

describe('createListingSchema — terrain', () => {
  it('refuse un terrain de 10 m² (hors bornes)', () => {
    const r = createListingSchema.safeParse({ ...venteTerrain, surfaceM2: 10 });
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

  it('accepte un changement de prix de vente', () => {
    expect(updateListingSchema.safeParse({ prixVente: 30_000_000 }).success).toBe(true);
  });
});
