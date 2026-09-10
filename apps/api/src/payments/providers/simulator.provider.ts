import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { paymentWebhookSchema } from '@monbail/domain';
import { WebhookVerifier } from '../../common/webhooks/webhook-verifier.js';
import { AppConfigService } from '../../config/config.module.js';
import type {
  InitiatePaymentInput,
  InitiatePaymentResult,
  ParsedWebhook,
  ParseWebhookInput,
  PaymentProvider,
} from './payment-provider.js';

/**
 * Prestataire de paiement **simulé**, pleinement fonctionnel : il attribue une
 * référence et laisse `SimulatorSweepService` émettre, après un court délai, un
 * webhook signé de confirmation — exactement le chemin qu'un PSP réel emprunte.
 *
 * Le webhook du simulateur est déjà au format interne (`paymentWebhookSchema`),
 * signé en `HMAC-SHA256("<timestamp>.<corps>")` avec `PAYMENT_WEBHOOK_SECRET`.
 *
 * Convention de test :
 *   - encaissement : un numéro payeur se terminant par `0000` échoue ;
 *   - versement sortant : un numéro bénéficiaire se terminant par `9999` échoue
 *     (couvre `onPayoutFailed` + la régularisation admin sans PSP réel) ;
 *   - tout le reste réussit.
 */
@Injectable()
export class SimulatorProvider implements PaymentProvider {
  readonly name = 'simulator';

  constructor(
    private readonly verifier: WebhookVerifier,
    private readonly config: AppConfigService,
  ) {}

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const prefix = input.payout ? 'simo' : 'simi';
    return Promise.resolve({ providerRef: `${prefix}_${randomUUID()}` });
  }

  async parseWebhook({ rawBody, headers }: ParseWebhookInput): Promise<ParsedWebhook> {
    const verification = this.verifier.verify({
      rawBody,
      signature: headers['x-webhook-signature'],
      timestamp: headers['x-webhook-timestamp'],
      secret: this.config.get('PAYMENT_WEBHOOK_SECRET'),
      scheme: 'timestamp.body',
      encoding: 'hex',
      toleranceSeconds: this.config.get('PAYMENT_WEBHOOK_TOLERANCE_S'),
    });
    if (!verification.valid) {
      return { verified: false, reason: verification.reason };
    }

    const parsed = paymentWebhookSchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) {
      return { verified: true, reason: 'corps illisible', ignore: true };
    }
    return { verified: true, payload: parsed.data };
  }

  /** Résultat que le simulateur fera « constater » par webhook pour ce paiement. */
  static issue(payerPhone: string | null, payout: boolean): 'succeeded' | 'failed' {
    const digits = payerPhone?.replace(/\D/g, '') ?? '';
    if (!payout && digits.endsWith('0000')) return 'failed';
    if (payout && digits.endsWith('9999')) return 'failed';
    return 'succeeded';
  }
}
