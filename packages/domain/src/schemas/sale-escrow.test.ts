import { describe, expect, it } from 'vitest';
import { calculerSequestreVente, marquerActeNotarieSchema } from './sale-escrow.js';

describe('calculerSequestreVente', () => {
  const base = {
    prixVente: 50_000_000,
    tauxArrhes: 0.1,
    tauxCommission: 0.01,
    fraisServiceFixe: 50_000,
    tauxFondsGarantie: 0.15,
  };

  it('calcule des arrhes et une commission libres, proportionnelles au prix', () => {
    const b = calculerSequestreVente(base);
    expect(b.arrhes).toBe(5_000_000);
    expect(b.commission).toBe(500_000);
    expect(b.fondsGarantie).toBe(75_000);
    expect(b.commissionNette).toBe(425_000);
    expect(b.soldeChezNotaire).toBe(45_000_000);
    expect(b.netVendeurSurArrhes).toBe(4_500_000); // arrhes - commission
  });

  it('le total déposé par l’acheteur = arrhes + frais de service', () => {
    const b = calculerSequestreVente(base);
    expect(b.totalADeposer).toBe(5_050_000);
  });

  it('ne rend jamais un net vendeur négatif', () => {
    const b = calculerSequestreVente({ ...base, prixVente: 1_000_000, tauxArrhes: 0.01 });
    expect(b.netVendeurSurArrhes).toBeGreaterThanOrEqual(0);
  });

  it('exige le nom du notaire pour constater l’acte', () => {
    expect(() =>
      marquerActeNotarieSchema.parse({
        saleEscrowId: '00000000-0000-0000-0000-000000000000',
        notaireNom: 'M',
      }),
    ).toThrow();
    expect(
      marquerActeNotarieSchema.parse({
        saleEscrowId: '00000000-0000-0000-0000-000000000000',
        notaireNom: 'Me Konan',
      }).notaireNom,
    ).toBe('Me Konan');
  });
});
