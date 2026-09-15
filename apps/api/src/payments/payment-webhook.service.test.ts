import { UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentWebhookInput } from '@monbail/domain';
import { WebhookVerifier } from '../common/webhooks/webhook-verifier.js';
import { PaymentWebhookService } from './payment-webhook.service.js';
import { SimulatorProvider } from './providers/simulator.provider.js';
import { signerWebhook } from './providers/webhook-signature.js';

const SECRET = 'secret_webhook_de_test_1234';

/** En-têtes du webhook simulateur (schéma « timestamp.body »). */
function heads(timestamp: string, signature: string): Record<string, string> {
  return { 'x-webhook-signature': signature, 'x-webhook-timestamp': timestamp };
}

function makeService(overrides: { payment?: Record<string, unknown> | null; seenEvent?: boolean }) {
  const escrow = {
    onDepositConfirmed: vi.fn().mockResolvedValue(undefined),
    onDepositFailed: vi.fn().mockResolvedValue(undefined),
    onPayoutConfirmed: vi.fn().mockResolvedValue(undefined),
    onPayoutFailed: vi.fn().mockResolvedValue(undefined),
  };
  const saleEscrow = {
    onArrhesConfirmed: vi.fn().mockResolvedValue(undefined),
    onArrhesFailed: vi.fn().mockResolvedValue(undefined),
    onPayoutConfirmed: vi.fn().mockResolvedValue(undefined),
    onPayoutFailed: vi.fn().mockResolvedValue(undefined),
  };
  const stayEscrow = {
    onDepositConfirmed: vi.fn().mockResolvedValue(undefined),
    onDepositFailed: vi.fn().mockResolvedValue(undefined),
    onPayoutConfirmed: vi.fn().mockResolvedValue(undefined),
    onPayoutFailed: vi.fn().mockResolvedValue(undefined),
  };
  const locationVenteEscrow = {
    onDepositConfirmed: vi.fn().mockResolvedValue(undefined),
    onDepositFailed: vi.fn().mockResolvedValue(undefined),
    onEcheanceConfirmee: vi.fn().mockResolvedValue(undefined),
    onEcheanceEchouee: vi.fn().mockResolvedValue(undefined),
    onPayoutConfirmed: vi.fn().mockResolvedValue(undefined),
    onPayoutFailed: vi.fn().mockResolvedValue(undefined),
  };
  const prisma = {
    paymentEvent: {
      create: vi.fn().mockResolvedValue({ id: 'evt-row' }),
      findUnique: vi
        .fn()
        .mockResolvedValue(overrides.seenEvent ? { id: 'seen', outcome: 'APPLIQUE' } : null),
      update: vi.fn().mockResolvedValue({}),
    },
    payment: {
      findFirst: vi.fn().mockResolvedValue(overrides.payment ?? null),
      findUnique: vi.fn().mockResolvedValue(overrides.payment ?? null),
    },
  };
  const idempotency = {
    run: vi.fn().mockImplementation(async (_k: string, _t: number, op: () => Promise<unknown>) => ({
      replayed: false,
      result: await op(),
    })),
  };
  const config = { get: (k: string) => (k === 'PAYMENT_WEBHOOK_SECRET' ? SECRET : 300) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const monetization = { onPaid: vi.fn().mockResolvedValue(undefined) };

  const provider = new SimulatorProvider(new WebhookVerifier(), config as never);

  const service = new PaymentWebhookService(
    prisma as never,
    idempotency as never,
    audit as never,
    escrow as never,
    saleEscrow as never,
    stayEscrow as never,
    locationVenteEscrow as never,
    provider,
    monetization as never,
  );
  return { service, prisma, escrow, saleEscrow, stayEscrow, locationVenteEscrow, idempotency };
}

function signed(payload: PaymentWebhookInput, secret = SECRET) {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  return { body, timestamp, signature: signerWebhook(secret, timestamp, body) };
}

const basePayload: PaymentWebhookInput = {
  eventId: 'evt_1',
  providerRef: 'simi_abc',
  event: 'payment.succeeded',
  amount: 402_000,
  currency: 'XOF',
  occurredAt: new Date().toISOString(),
};

describe('PaymentWebhookService.ingest', () => {
  let mocks: ReturnType<typeof makeService>;
  beforeEach(() => {
    mocks = makeService({
      payment: {
        id: 'pay-1',
        purpose: 'DEPOT_SEQUESTRE',
        providerRef: 'simi_abc',
        saleEscrowId: null,
        status: 'EN_ATTENTE',
      },
    });
  });

  it('rejette une signature invalide sans rien dispatcher', async () => {
    const { body, timestamp } = signed(basePayload);
    await expect(
      mocks.service.ingest({
        provider: 'simulator',
        rawBody: body,
        headers: heads(timestamp, 'deadbeef'),
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(mocks.escrow.onDepositConfirmed).not.toHaveBeenCalled();
  });

  it('rejette une signature calculée avec un mauvais secret', async () => {
    const { body, timestamp, signature } = signed(basePayload, 'mauvais_secret_aaaaaaaa');
    await expect(
      mocks.service.ingest({ provider: 'simulator', rawBody: body, headers: heads(timestamp, signature) }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('applique un encaissement confirmé au bon service avec le montant du webhook', async () => {
    const { body, timestamp, signature } = signed(basePayload);
    const res = await mocks.service.ingest({
      provider: 'simulator',
      rawBody: body,
      headers: heads(timestamp, signature),
    });
    expect(res.status).toBe('applique');
    expect(mocks.escrow.onDepositConfirmed).toHaveBeenCalledWith('pay-1', 402_000);
  });

  it('route un échec de paiement vers onDepositFailed', async () => {
    const { body, timestamp, signature } = signed({ ...basePayload, event: 'payment.failed' });
    await mocks.service.ingest({ provider: 'simulator', rawBody: body, headers: heads(timestamp, signature) });
    expect(mocks.escrow.onDepositFailed).toHaveBeenCalled();
    expect(mocks.escrow.onDepositConfirmed).not.toHaveBeenCalled();
  });

  it('ignore un événement déjà vu (déduplication persistante)', async () => {
    const deja = makeService({
      payment: {
        id: 'pay-1',
        purpose: 'DEPOT_SEQUESTRE',
        providerRef: 'simi_abc',
        saleEscrowId: null,
        status: 'EN_ATTENTE',
      },
      seenEvent: true,
    });
    const { body, timestamp, signature } = signed(basePayload);
    const res = await deja.service.ingest({
      provider: 'simulator',
      rawBody: body,
      headers: heads(timestamp, signature),
    });
    expect(res.status).toBe('ignore_doublon');
    expect(deja.escrow.onDepositConfirmed).not.toHaveBeenCalled();
  });

  it('accuse réception sans effet quand aucun paiement ne correspond', async () => {
    const sans = makeService({ payment: null });
    const { body, timestamp, signature } = signed(basePayload);
    const res = await sans.service.ingest({
      provider: 'simulator',
      rawBody: body,
      headers: heads(timestamp, signature),
    });
    expect(res.status).toBe('sans_correspondance');
  });

  it('route un versement au bailleur en échec vers onPayoutFailed', async () => {
    const payout = makeService({
      payment: {
        id: 'pay-po',
        purpose: 'LIBERATION_BAILLEUR',
        providerRef: 'simo_po',
        saleEscrowId: null,
        status: 'EN_ATTENTE',
      },
    });
    const { body, timestamp, signature } = signed({
      ...basePayload,
      providerRef: 'simo_po',
      event: 'payment.failed',
    });
    await payout.service.ingest({
      provider: 'simulator',
      rawBody: body,
      headers: heads(timestamp, signature),
    });
    expect(payout.escrow.onPayoutFailed).toHaveBeenCalledWith('pay-po', expect.any(String));
    expect(payout.escrow.onPayoutConfirmed).not.toHaveBeenCalled();
  });

  it('ingestPayoutOutcome applique un résultat de virement CinetPay avec son motif', async () => {
    const po = makeService({
      payment: {
        id: 'pay-cp',
        purpose: 'LIBERATION_HOTE',
        providerRef: 'pay-cp',
        saleEscrowId: null,
        status: 'EN_ATTENTE',
      },
    });
    await po.service.ingestPayoutOutcome(
      {
        eventId: 'cinetpay-transfer:pay-cp:ko',
        providerRef: 'pay-cp',
        event: 'payment.failed',
        amount: 50_000,
        currency: 'XOF',
        occurredAt: new Date().toISOString(),
      },
      'float insuffisant',
    );
    expect(po.stayEscrow.onPayoutFailed).toHaveBeenCalledWith('pay-cp', 'float insuffisant');
  });

  it('route un dépôt de location-vente vers le bon service (routage par FK)', async () => {
    const lv = makeService({
      payment: {
        id: 'pay-lv',
        purpose: 'DEPOT_SEQUESTRE',
        providerRef: 'simi_lv',
        saleEscrowId: null,
        locationVenteEscrowId: 'lv-1',
        status: 'EN_ATTENTE',
      },
    });
    const { body, timestamp, signature } = signed({ ...basePayload, providerRef: 'simi_lv' });
    await lv.service.ingest({ provider: 'simulator', rawBody: body, headers: heads(timestamp, signature) });
    expect(lv.locationVenteEscrow.onDepositConfirmed).toHaveBeenCalledWith('pay-lv', 402_000);
    expect(lv.escrow.onDepositConfirmed).not.toHaveBeenCalled();
  });

  it('route une échéance mensuelle de location-vente vers onEcheanceConfirmee', async () => {
    const echeance = makeService({
      payment: {
        id: 'pay-echeance',
        purpose: 'LOYER_MENSUEL',
        providerRef: 'simi_ech',
        saleEscrowId: null,
        locationVenteEscrowId: 'lv-1',
        status: 'EN_ATTENTE',
      },
    });
    const { body, timestamp, signature } = signed({ ...basePayload, providerRef: 'simi_ech' });
    await echeance.service.ingest({ provider: 'simulator', rawBody: body, headers: heads(timestamp, signature) });
    expect(echeance.locationVenteEscrow.onEcheanceConfirmee).toHaveBeenCalledWith('pay-echeance', 402_000);
  });

  it('route un versement bailleur de location-vente vers le bon service (routage par FK)', async () => {
    const payout = makeService({
      payment: {
        id: 'pay-lv-po',
        purpose: 'LIBERATION_BAILLEUR',
        providerRef: 'simo_lv_po',
        saleEscrowId: null,
        locationVenteEscrowId: 'lv-1',
        status: 'EN_ATTENTE',
      },
    });
    const { body, timestamp, signature } = signed({
      ...basePayload,
      providerRef: 'simo_lv_po',
      event: 'payment.failed',
    });
    await payout.service.ingest({ provider: 'simulator', rawBody: body, headers: heads(timestamp, signature) });
    expect(payout.locationVenteEscrow.onPayoutFailed).toHaveBeenCalledWith('pay-lv-po', expect.any(String));
    expect(payout.escrow.onPayoutFailed).not.toHaveBeenCalled();
  });

  it('route un remboursement de vente vers le service de vente', async () => {
    const vente = makeService({
      payment: {
        id: 'pay-9',
        purpose: 'REMBOURSEMENT',
        providerRef: 'simo_xyz',
        saleEscrowId: 'sale-1',
        status: 'EN_ATTENTE',
      },
    });
    const { body, timestamp, signature } = signed({ ...basePayload, providerRef: 'simo_xyz' });
    await vente.service.ingest({ provider: 'simulator', rawBody: body, headers: heads(timestamp, signature) });
    expect(vente.saleEscrow.onPayoutConfirmed).toHaveBeenCalledWith('pay-9', 'refund');
  });
});
