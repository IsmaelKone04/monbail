import { createHmac } from 'node:crypto';

/**
 * Signature d'un webhook de paiement, schéma « timestamp.body » (style Stripe) :
 * `HMAC-SHA256(secret, "<timestamp>.<corps brut>")` en hexadécimal.
 *
 * Utilisé côté simulateur pour *émettre* un webhook signé, et côté
 * `WebhookVerifier` pour le *vérifier* — les deux doivent rester alignés.
 */
export function signerWebhook(secret: string, timestamp: string, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}
