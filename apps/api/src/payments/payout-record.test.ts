import { describe, expect, it } from 'vitest';
import { donneesVersement, MOTIF_VERSEMENT_SANS_COMPTE_MM } from './payout-record.js';

const commun = {
  id: 'pay-1',
  purpose: 'LIBERATION_BAILLEUR' as const,
  provider: 'cinetpay',
  idempotencyKey: 'escrow-payout:esc-1',
  amount: 190_000,
  currency: 'XOF',
};

describe('donneesVersement', () => {
  it('rend un versement EN_ATTENTE quand le bénéficiaire a un compte Mobile Money', () => {
    const data = donneesVersement({
      ...commun,
      providerRef: 'pay-1',
      beneficiaire: { operator: 'ORANGE', phone: '+2250700000001' },
      cible: { escrowId: 'esc-1' },
    });
    expect(data).toMatchObject({
      id: 'pay-1',
      escrowId: 'esc-1',
      saleEscrowId: null,
      reservationEscrowId: null,
      status: 'EN_ATTENTE',
      operator: 'ORANGE',
      payerPhone: '+2250700000001',
      providerRef: 'pay-1',
    });
    expect(data.failureReason).toBeUndefined();
  });

  it('rend un versement ECHOUE explicite quand le bénéficiaire n’a pas de compte Mobile Money', () => {
    const data = donneesVersement({
      ...commun,
      providerRef: '',
      beneficiaire: null,
      cible: { escrowId: 'esc-1' },
    });
    expect(data).toMatchObject({
      status: 'ECHOUE',
      operator: null,
      payerPhone: null,
      providerRef: null,
      failureReason: MOTIF_VERSEMENT_SANS_COMPTE_MM,
    });
  });

  it('n’attribue une providerRef vide sur aucun champ (unicité respectée)', () => {
    const data = donneesVersement({
      ...commun,
      providerRef: '',
      beneficiaire: { operator: 'WAVE', phone: '+2250500000002' },
      cible: { saleEscrowId: 'sale-9' },
    });
    expect(data.providerRef).toBeNull();
    expect(data.saleEscrowId).toBe('sale-9');
    expect(data.escrowId).toBeNull();
  });
});
