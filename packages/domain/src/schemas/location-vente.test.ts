import { describe, expect, it } from 'vitest';
import {
  calculerEcheanceLocationVente,
  calculerLiberationOptionLevee,
  calculerOuvertureLocationVente,
  echeanceLocationVenteValide,
  marquerActeNotarieLocationVenteSchema,
} from './location-vente.js';

describe('calculerOuvertureLocationVente', () => {
  it('ne prélève aucune commission à l’ouverture — l’avance intégrale revient au bailleur', () => {
    const b = calculerOuvertureLocationVente({
      loyerMensuel: 150_000,
      avanceDemandee: 300_000,
      cautionDemandee: 300_000,
      fraisServiceFixe: 2_000,
    });
    expect(b.netBailleurAvance).toBe(300_000);
    expect(b.totalADeposer).toBe(602_000);
  });
});

describe('calculerEcheanceLocationVente', () => {
  it('crédite la part convenue vers le prix d’achat et verse le reste net au bailleur', () => {
    const b = calculerEcheanceLocationVente({
      loyerMensuel: 150_000,
      partAchatPourcentage: 30,
      tauxCommission: 0.05,
    });
    expect(b.creditAchat).toBe(45_000);
    expect(b.commission).toBe(7_500);
    expect(b.netProprietaire).toBe(97_500);
    expect(b.creditAchat + b.commission + b.netProprietaire).toBe(b.loyerMensuel);
  });

  it('échoue explicitement (pas de clamp silencieux) si le net bailleur serait négatif', () => {
    const b = calculerEcheanceLocationVente({
      loyerMensuel: 100_000,
      partAchatPourcentage: 70,
      tauxCommission: 0.5,
    });
    expect(b.netProprietaire).toBeLessThanOrEqual(0);
    expect(echeanceLocationVenteValide(b)).toBe(false);
  });

  it('accepte une échéance dont le net bailleur reste positif', () => {
    const b = calculerEcheanceLocationVente({
      loyerMensuel: 100_000,
      partAchatPourcentage: 30,
      tauxCommission: 0.05,
    });
    expect(echeanceLocationVenteValide(b)).toBe(true);
  });
});

describe('calculerLiberationOptionLevee', () => {
  it('sépare le crédit-achat libéré au vendeur du solde réglé chez le notaire', () => {
    const b = calculerLiberationOptionLevee({
      prixConvenu: 25_000_000,
      montantCreditAchatAccumule: 1_080_000,
    });
    expect(b.montantLibereVendeur).toBe(1_080_000);
    expect(b.soldeChezNotaire).toBe(23_920_000);
  });

  it('ne rend jamais un solde notaire négatif si le crédit dépasse le prix convenu', () => {
    const b = calculerLiberationOptionLevee({
      prixConvenu: 500_000,
      montantCreditAchatAccumule: 900_000,
    });
    expect(b.soldeChezNotaire).toBe(0);
  });
});

describe('marquerActeNotarieLocationVenteSchema', () => {
  it('exige le nom du notaire pour constater l’acte', () => {
    expect(() =>
      marquerActeNotarieLocationVenteSchema.parse({
        locationVenteEscrowId: '00000000-0000-0000-0000-000000000000',
        notaireNom: 'M',
      }),
    ).toThrow();
    expect(
      marquerActeNotarieLocationVenteSchema.parse({
        locationVenteEscrowId: '00000000-0000-0000-0000-000000000000',
        notaireNom: 'Me Konan',
      }).notaireNom,
    ).toBe('Me Konan');
  });
});
