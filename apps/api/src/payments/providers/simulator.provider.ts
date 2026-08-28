import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentProvider,
} from './payment-provider.js';

/**
 * Prestataire de paiement **simulé**, pleinement fonctionnel : il attribue une
 * référence et laisse `SimulatorSweepService` émettre, après un court délai, un
 * webhook signé de confirmation — exactement le chemin qu'un PSP réel emprunte.
 *
 * Convention de test : un numéro payeur se terminant par `0000` échoue (webhook
 * `payment.failed`), tout le reste réussit.
 */
@Injectable()
export class SimulatorProvider implements PaymentProvider {
  readonly name = 'simulator';

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const prefix = input.payout ? 'simo' : 'simi';
    return Promise.resolve({ providerRef: `${prefix}_${randomUUID()}` });
  }

  /** Résultat que le simulateur fera « constater » par webhook pour ce paiement. */
  static issue(payerPhone: string | null, payout: boolean): 'succeeded' | 'failed' {
    if (!payout && payerPhone && payerPhone.replace(/\D/g, '').endsWith('0000')) return 'failed';
    return 'succeeded';
  }
}
