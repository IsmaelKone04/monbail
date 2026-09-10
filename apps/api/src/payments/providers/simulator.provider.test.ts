import { describe, expect, it } from 'vitest';
import { WebhookVerifier } from '../../common/webhooks/webhook-verifier.js';
import { signerWebhook } from './webhook-signature.js';
import { SimulatorProvider } from './simulator.provider.js';

const config = { get: (k: string) => (k === 'PAYMENT_WEBHOOK_SECRET' ? 'secret_partage_1234' : 300) };

describe('SimulatorProvider', () => {
  const provider = new SimulatorProvider(new WebhookVerifier(), config as never);

  it('attribue une référence distincte encaissement / versement', async () => {
    const encaissement = await provider.initiate({
      amount: 1000,
      currency: 'XOF',
      operator: 'ORANGE',
      phone: '+2250700000001',
      reference: 'p1',
      purpose: 'DEPOT_SEQUESTRE',
    });
    const versement = await provider.initiate({
      amount: 1000,
      currency: 'XOF',
      operator: 'ORANGE',
      phone: '+2250700000001',
      reference: 'p2',
      purpose: 'LIBERATION_BAILLEUR',
      payout: true,
    });
    expect(encaissement.providerRef).toMatch(/^simi_/);
    expect(versement.providerRef).toMatch(/^simo_/);
  });

  it('fait échouer un encaissement dont le numéro se termine par 0000', () => {
    expect(SimulatorProvider.issue('+2250700000000', false)).toBe('failed');
    expect(SimulatorProvider.issue('+2250700000001', false)).toBe('succeeded');
  });

  it('fait échouer un versement dont le numéro bénéficiaire se termine par 9999', () => {
    expect(SimulatorProvider.issue('+2250700009999', true)).toBe('failed');
    expect(SimulatorProvider.issue('+2250700000000', true)).toBe('succeeded');
    // Le suffixe d'échec d'encaissement ne s'applique pas aux versements.
    expect(SimulatorProvider.issue('+2250700000000', false)).toBe('failed');
  });
});

describe('signerWebhook', () => {
  it('produit une signature HMAC-SHA256 hex déterministe sur "timestamp.body"', () => {
    const a = signerWebhook('secret_partage_1234', '1700000000', '{"a":1}');
    const b = signerWebhook('secret_partage_1234', '1700000000', '{"a":1}');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(signerWebhook('secret_partage_1234', '1700000001', '{"a":1}')).not.toBe(a);
  });
});
