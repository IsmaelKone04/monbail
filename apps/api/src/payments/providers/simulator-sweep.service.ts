import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import type { PaymentWebhookInput } from '@monbail/domain';
import { AppConfigService } from '../../config/config.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PaymentWebhookService } from '../payment-webhook.service.js';
import { SimulatorProvider } from './simulator.provider.js';
import { signerWebhook } from './webhook-signature.js';

const PAYOUT_PURPOSES = new Set([
  'LIBERATION_BAILLEUR',
  'LIBERATION_VENDEUR',
  'LIBERATION_HOTE',
  'REMBOURSEMENT',
]);

/**
 * Joue le rôle du prestataire Mobile Money : après `PAYMENT_SIMULATOR_DELAY_MS`,
 * il « constate » chaque paiement en attente et émet vers l'API un **webhook
 * signé** — exactement comme le ferait CinetPay / Bizao. Le chemin de vérification
 * (signature, fraîcheur, déduplication, idempotence) est donc éprouvé en continu.
 */
@Injectable()
export class SimulatorSweepService {
  private readonly logger = new Logger(SimulatorSweepService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly webhooks: PaymentWebhookService,
  ) {}

  @Interval('simulator-payments-sweep', 2_000)
  async sweep(): Promise<void> {
    if (this.config.get('PAYMENT_PROVIDER') !== 'simulator') return;

    const seuil = new Date(Date.now() - this.config.get('PAYMENT_SIMULATOR_DELAY_MS'));
    const murs = await this.prisma.payment.findMany({
      where: { provider: 'simulator', status: 'EN_ATTENTE', initiatedAt: { lt: seuil } },
      take: 20,
    });

    for (const p of murs) {
      const payout = PAYOUT_PURPOSES.has(p.purpose);
      const issue = SimulatorProvider.issue(p.payerPhone, payout);
      const payload: PaymentWebhookInput = {
        eventId: `sim_evt_${randomUUID()}`,
        providerRef: p.providerRef ?? p.id,
        event: issue === 'failed' ? 'payment.failed' : 'payment.succeeded',
        amount: p.amount,
        currency: p.currency,
        operator: p.operator ?? undefined,
        occurredAt: new Date().toISOString(),
      };
      const body = JSON.stringify(payload);
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = signerWebhook(this.config.get('PAYMENT_WEBHOOK_SECRET'), timestamp, body);

      try {
        await this.webhooks.ingest({
          provider: 'simulator',
          rawBody: body,
          headers: { 'x-webhook-signature': signature, 'x-webhook-timestamp': timestamp },
        });
      } catch (e) {
        this.logger.error(
          `Simulateur : webhook non appliqué pour le paiement ${p.id} : ${(e as Error).message}`,
        );
      }
    }
  }
}
