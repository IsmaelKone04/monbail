import { createHmac } from 'node:crypto';
import { NotImplementedException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CinetPayProvider, mapOperator } from './cinetpay.provider.js';

const CFG: Record<string, string> = {
  CINETPAY_API_KEY: 'apikey-test',
  CINETPAY_SITE_ID: '5885221',
  CINETPAY_SECRET_KEY: 'secret-test-key',
  CINETPAY_BASE_URL: 'https://api-checkout.cinetpay.com',
  API_PUBLIC_URL: 'https://api.monbail.ci',
  API_GLOBAL_PREFIX: 'api',
  PAYMENT_RETURN_URL: 'https://monbail.ci/compte/sequestres',
};

function makeProvider(overrides: Partial<Record<string, string>> = {}) {
  const store = { ...CFG, ...overrides };
  const config = { get: (k: string) => store[k] ?? '' };
  return new CinetPayProvider(config as never);
}

/** Champs d'une notification CinetPay + calcul du `x-token` associé. */
function notif(fields: Record<string, string>) {
  const full = {
    cpm_site_id: '5885221',
    cpm_trans_id: 'PAY-123',
    cpm_trans_date: '2026-09-08 10:00:00',
    cpm_amount: '402000',
    cpm_currency: 'XOF',
    signature: 'sig-cinetpay',
    payment_method: 'OM',
    cel_phone_num: '0700000001',
    cpm_phone_prefixe: '225',
    cpm_language: 'fr',
    cpm_version: 'V4',
    cpm_payment_config: 'SINGLE',
    cpm_page_action: 'PAYMENT',
    cpm_custom: '',
    cpm_designation: 'monbail — DEPOT_SEQUESTRE',
    cpm_error_message: '',
    ...fields,
  };
  const order = [
    'cpm_site_id',
    'cpm_trans_id',
    'cpm_trans_date',
    'cpm_amount',
    'cpm_currency',
    'signature',
    'payment_method',
    'cel_phone_num',
    'cpm_phone_prefixe',
    'cpm_language',
    'cpm_version',
    'cpm_payment_config',
    'cpm_page_action',
    'cpm_custom',
    'cpm_designation',
    'cpm_error_message',
  ];
  const message = order.map((k) => full[k as keyof typeof full] ?? '').join('');
  const token = createHmac('sha256', CFG.CINETPAY_SECRET_KEY).update(message).digest('hex');
  const body = new URLSearchParams(full).toString();
  return { body, token };
}

function mockFetch(handler: (url: string, init: RequestInit) => unknown) {
  return vi.fn(async (url: string, init: RequestInit) => ({
    ok: true,
    json: async () => handler(url, init),
  })) as unknown as typeof fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CinetPayProvider.initiate', () => {
  it('refuse un versement sortant (API Transfer non branchée)', async () => {
    await expect(
      makeProvider().initiate({
        amount: 1000,
        currency: 'XOF',
        operator: 'ORANGE',
        phone: '+2250700000001',
        reference: 'p1',
        purpose: 'LIBERATION_BAILLEUR',
        payout: true,
      }),
    ).rejects.toBeInstanceOf(NotImplementedException);
  });

  it('refuse de fonctionner sans clés', async () => {
    await expect(
      makeProvider({ CINETPAY_API_KEY: '' }).initiate({
        amount: 1000,
        currency: 'XOF',
        operator: 'ORANGE',
        phone: '+2250700000001',
        reference: 'p1',
        purpose: 'DEPOT_SEQUESTRE',
      }),
    ).rejects.toBeInstanceOf(NotImplementedException);
  });

  it('renvoie une URL de paiement et arrondit le montant XOF au multiple de 5', async () => {
    let sent: Record<string, unknown> = {};
    vi.stubGlobal(
      'fetch',
      mockFetch((_url, init) => {
        sent = JSON.parse(String(init.body));
        return { code: '201', message: 'CREATED', data: { payment_url: 'https://checkout.cinetpay.com/x', payment_token: 'tok' } };
      }),
    );
    const res = await makeProvider().initiate({
      amount: 402_001,
      currency: 'XOF',
      operator: 'ORANGE',
      phone: '+2250700000001',
      reference: 'PAY-123',
      purpose: 'DEPOT_SEQUESTRE',
    });
    expect(res.providerRef).toBe('PAY-123');
    expect(res.redirectUrl).toBe('https://checkout.cinetpay.com/x');
    expect(sent.amount).toBe(402_005);
    expect(sent.notify_url).toBe('https://api.monbail.ci/api/webhooks/paiement/cinetpay');
  });
});

describe('CinetPayProvider.parseWebhook', () => {
  it('rejette un x-token invalide', async () => {
    const { body } = notif({});
    const res = await makeProvider().parseWebhook({ rawBody: body, headers: { 'x-token': 'faux' } });
    expect(res.verified).toBe(false);
  });

  it('confirme un paiement ACCEPTED via /check et normalise', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(() => ({
        code: '00',
        message: 'SUCCES',
        data: { status: 'ACCEPTED', amount: '402005', currency: 'XOF', payment_method: 'OM', payment_date: '2026-09-08 10:01:00' },
      })),
    );
    const { body, token } = notif({});
    const res = await makeProvider().parseWebhook({ rawBody: body, headers: { 'x-token': token } });
    expect(res.verified).toBe(true);
    expect(res.payload).toMatchObject({
      providerRef: 'PAY-123',
      event: 'payment.succeeded',
      amount: 402_005,
      currency: 'XOF',
      operator: 'ORANGE',
    });
    expect(res.payload?.eventId).toBe('cinetpay:PAY-123:ok');
  });

  it('marque un paiement REFUSED comme échoué', async () => {
    vi.stubGlobal('fetch', mockFetch(() => ({ code: '627', data: { status: 'REFUSED' } })));
    const { body, token } = notif({});
    const res = await makeProvider().parseWebhook({ rawBody: body, headers: { 'x-token': token } });
    expect(res.payload?.event).toBe('payment.failed');
  });

  it('ignore un statut non terminal (PENDING)', async () => {
    vi.stubGlobal('fetch', mockFetch(() => ({ code: '662', data: { status: 'PENDING' } })));
    const { body, token } = notif({});
    const res = await makeProvider().parseWebhook({ rawBody: body, headers: { 'x-token': token } });
    expect(res.verified).toBe(true);
    expect(res.ignore).toBe(true);
    expect(res.payload).toBeUndefined();
  });
});

describe('mapOperator', () => {
  it('reconnaît les libellés CinetPay', () => {
    expect(mapOperator('OM')).toBe('ORANGE');
    expect(mapOperator('ORANGE_MONEY_CI')).toBe('ORANGE');
    expect(mapOperator('MOMO')).toBe('MTN');
    expect(mapOperator('MTN_MOMO_CI')).toBe('MTN');
    expect(mapOperator('FLOOZ')).toBe('MOOV');
    expect(mapOperator('WAVE_CI')).toBe('WAVE');
    expect(mapOperator('???')).toBeUndefined();
  });
});
