import { Global, Module } from '@nestjs/common';
import { IdempotencyService } from './idempotency/idempotency.service.js';
import { WebhookVerifier } from './webhooks/webhook-verifier.js';

/**
 * Garde-fous du flux d'argent, disponibles globalement pour le module de
 * paiement / séquestre (jalon M6) :
 *   - `IdempotencyService` : exécution unique par clé (Redis), contre le
 *     double-paiement et la double-libération de fonds ;
 *   - `WebhookVerifier` : authentification des webhooks des prestataires de
 *     paiement (HMAC-SHA256 à temps constant + fenêtre anti-rejeu).
 *
 * La déduplication persistante des événements PSP (table `payment_event`), le
 * grand livre (`ledger_entry`) et la machine à états transactionnelle sont
 * spécifiés dans `docs/SECURITE.md` et implémentés au jalon M6.
 */
@Global()
@Module({
  providers: [IdempotencyService, WebhookVerifier],
  exports: [IdempotencyService, WebhookVerifier],
})
export class MoneyGuardsModule {}
