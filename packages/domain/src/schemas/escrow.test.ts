import { describe, expect, it } from 'vitest';
import {
  arbitrageSchema,
  calculerEscrow,
  fundEscrowSchema,
  paymentWebhookSchema,
} from './escrow.js';

describe('calculerEscrow', () => {
  const base = {
    loyerMensuel: 100_000,
    avanceDemandee: 200_000,
    cautionDemandee: 200_000,
    tauxCommission: 0.05,
    fraisServiceFixe: 2_000,
    tauxFondsGarantie: 0.15,
  };

  it('prélève la commission sur l’avance et le fonds de garantie sur la commission', () => {
    const b = calculerEscrow(base);
    expect(b.commission).toBe(10_000); // 5 % de 200 000
    expect(b.fondsGarantie).toBe(1_500); // 15 % de 10 000
    expect(b.commissionNette).toBe(8_500);
    expect(b.netBailleurAvance).toBe(190_000); // avance - commission
  });

  it('le total déposé par le locataire n’inclut pas le fonds de garantie', () => {
    const b = calculerEscrow(base);
    expect(b.totalADeposer).toBe(402_000); // avance + caution + frais
    // conservation : net bailleur + commission nette + fonds garantie + frais = avance + frais
    expect(b.netBailleurAvance + b.commissionNette + b.fondsGarantie + b.fraisService).toBe(
      base.avanceDemandee + base.fraisServiceFixe,
    );
  });

  it('valide un numéro payeur et rejette un texte', () => {
    expect(
      fundEscrowSchema.parse({
        escrowId: '00000000-0000-0000-0000-000000000000',
        operator: 'ORANGE',
        payerPhone: '+225 07 00 00 00 00',
      }).payerPhone,
    ).toBe('+2250700000000');
    expect(() =>
      fundEscrowSchema.parse({
        escrowId: '00000000-0000-0000-0000-000000000000',
        operator: 'ORANGE',
        payerPhone: 'pas-un-numero',
      }),
    ).toThrow();
  });

  it('exige la part du bailleur pour un arbitrage PARTAGE', () => {
    expect(() =>
      arbitrageSchema.parse({
        escrowId: '00000000-0000-0000-0000-000000000000',
        issue: 'PARTAGE',
        motivation: 'moitié-moitié faute partagée',
      }),
    ).toThrow();
    expect(
      arbitrageSchema.parse({
        escrowId: '00000000-0000-0000-0000-000000000000',
        issue: 'PARTAGE',
        partBailleur: 0.5,
        motivation: 'moitié-moitié faute partagée',
      }).issue,
    ).toBe('PARTAGE');
  });

  it('accepte une charge utile de webhook bien formée', () => {
    const parsed = paymentWebhookSchema.parse({
      eventId: 'evt_1',
      providerRef: 'pay_1',
      event: 'payment.succeeded',
      amount: 402_000,
      occurredAt: '2026-08-31T10:00:00.000Z',
    });
    expect(parsed.currency).toBe('XOF');
  });
});
