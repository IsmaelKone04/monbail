import { afterEach, describe, expect, it, vi } from 'vitest';
import { CinetPayTransferClient } from './cinetpay-transfer.client.js';

const CFG: Record<string, string> = {
  CINETPAY_API_KEY: 'apikey-test',
  CINETPAY_TRANSFER_PASSWORD: 'transfer-pass',
  CINETPAY_TRANSFER_BASE_URL: 'https://client.cinetpay.com',
};

function makeClient(overrides: Partial<Record<string, string>> = {}) {
  const store = { ...CFG, ...overrides };
  return new CinetPayTransferClient({ get: (k: string) => store[k] ?? '' } as never);
}

/** Route les appels selon le chemin de l'URL. */
function router(routes: Record<string, (url: string, init?: RequestInit) => unknown>) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    const handler = Object.entries(routes).find(([p]) => path.endsWith(p))?.[1];
    return { ok: true, json: async () => (handler ? handler(url, init) : { code: '404' }) };
  }) as unknown as typeof fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('CinetPayTransferClient', () => {
  it('estConfigure reflète la présence des identifiants', () => {
    expect(makeClient().estConfigure()).toBe(true);
    expect(makeClient({ CINETPAY_TRANSFER_PASSWORD: '' }).estConfigure()).toBe(false);
  });

  it('met le jeton de session en cache (une seule authentification pour plusieurs appels)', async () => {
    let logins = 0;
    vi.stubGlobal(
      'fetch',
      router({
        '/v1/auth/login': () => {
          logins += 1;
          return { code: '0', data: { token: 'tok-1' } };
        },
        '/v1/transfer/check/balance': () => ({
          code: '0',
          data: { amount: 500_000, available: 480_000, currency: 'XOF' },
        }),
      }),
    );
    const client = makeClient();
    await client.balance();
    await client.balance();
    expect(logins).toBe(1);
  });

  it('send traite un doublon 724 comme « déjà soumis » sans lever', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        '/v1/auth/login': () => ({ code: '0', data: { token: 't' } }),
        '/v1/transfer/money/send/contact': () => ({ code: '724', message: 'TRANSACTION ALREADY EXISTS' }),
      }),
    );
    const res = await makeClient().send({
      prefix: '225',
      phone: '0700000001',
      amount: 190_000,
      clientTransactionId: 'p1',
      notifyUrl: 'https://api.monbail.ci/api/webhooks/paiement/cinetpay',
    });
    expect(res.alreadySubmitted).toBe(true);
  });

  it('check renvoie unknown quand CinetPay ne connaît pas la transaction', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        '/v1/auth/login': () => ({ code: '0', data: { token: 't' } }),
        '/v1/transfer/check/money': () => ({ code: '723', message: 'TRANSACTION NOT FOUND' }),
      }),
    );
    expect(await makeClient().check('p1')).toMatchObject({ status: 'unknown' });
  });

  it('check normalise un virement validé et un virement rejeté', async () => {
    const status = { value: 'VAL' as string };
    vi.stubGlobal(
      'fetch',
      router({
        '/v1/auth/login': () => ({ code: '0', data: { token: 't' } }),
        '/v1/transfer/check/money': () => ({
          code: '0',
          data: [{ treatment_status: status.value, comment: 'ok' }],
        }),
      }),
    );
    const client = makeClient();
    expect((await client.check('p1')).status).toBe('succeeded');
    status.value = 'REJEC';
    expect((await client.check('p1')).status).toBe('failed');
  });
});
