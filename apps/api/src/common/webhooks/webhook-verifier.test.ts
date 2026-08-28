import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebhookVerifier } from './webhook-verifier.js';

const SECRET = 'psp-webhook-secret-0123456789abcdef';

function sign(payload: string, encoding: 'hex' | 'base64' = 'hex'): string {
  return createHmac('sha256', SECRET).update(payload).digest(encoding);
}

describe('WebhookVerifier', () => {
  let verifier: WebhookVerifier;

  beforeEach(() => {
    verifier = new WebhookVerifier();
  });

  it('accepte une signature HMAC-SHA256 correcte sur le corps brut', () => {
    const rawBody = '{"event":"payment.success","amount":150000}';
    const result = verifier.verify({ rawBody, signature: sign(rawBody), secret: SECRET });
    expect(result.valid).toBe(true);
  });

  it('refuse une signature absente', () => {
    const result = verifier.verify({ rawBody: '{}', signature: undefined, secret: SECRET });
    expect(result).toEqual({ valid: false, reason: 'signature_absente' });
  });

  it('refuse une signature falsifiée', () => {
    const rawBody = '{"amount":150000}';
    const tampered = '{"amount":1500000}';
    const result = verifier.verify({ rawBody: tampered, signature: sign(rawBody), secret: SECRET });
    expect(result).toEqual({ valid: false, reason: 'signature_invalide' });
  });

  it('refuse une signature calculée avec un autre secret', () => {
    const rawBody = '{"amount":1}';
    const bad = createHmac('sha256', 'autre-secret').update(rawBody).digest('hex');
    const result = verifier.verify({ rawBody, signature: bad, secret: SECRET });
    expect(result.valid).toBe(false);
  });

  it('gère un corps fourni sous forme de Buffer', () => {
    const rawBody = Buffer.from('{"ok":true}', 'utf8');
    const result = verifier.verify({
      rawBody,
      signature: sign(rawBody.toString('utf8')),
      secret: SECRET,
    });
    expect(result.valid).toBe(true);
  });

  it('gère l’encodage base64', () => {
    const rawBody = '{"a":1}';
    const result = verifier.verify({
      rawBody,
      signature: sign(rawBody, 'base64'),
      secret: SECRET,
      encoding: 'base64',
    });
    expect(result.valid).toBe(true);
  });

  describe('schéma timestamp.body (anti-rejeu)', () => {
    it('accepte un horodatage frais', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-08-28T12:00:00Z'));
      const ts = Math.floor(Date.now() / 1000);
      const rawBody = '{"event":"x"}';
      const result = verifier.verify({
        rawBody,
        timestamp: ts,
        signature: sign(`${ts}.${rawBody}`),
        secret: SECRET,
        scheme: 'timestamp.body',
        toleranceSeconds: 300,
      });
      expect(result.valid).toBe(true);
      vi.useRealTimers();
    });

    it('refuse un horodatage périmé', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-08-28T12:00:00Z'));
      const ts = Math.floor(Date.now() / 1000) - 3600;
      const rawBody = '{"event":"x"}';
      const result = verifier.verify({
        rawBody,
        timestamp: ts,
        signature: sign(`${ts}.${rawBody}`),
        secret: SECRET,
        scheme: 'timestamp.body',
        toleranceSeconds: 300,
      });
      expect(result).toEqual({ valid: false, reason: 'horodatage_perime' });
      vi.useRealTimers();
    });

    it('refuse un horodatage absent quand le contrôle est actif', () => {
      const result = verifier.verify({
        rawBody: '{}',
        signature: 'peu importe',
        secret: SECRET,
        scheme: 'timestamp.body',
        toleranceSeconds: 300,
      });
      expect(result).toEqual({ valid: false, reason: 'horodatage_absent' });
    });
  });
});
