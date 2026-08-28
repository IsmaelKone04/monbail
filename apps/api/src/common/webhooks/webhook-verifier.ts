import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface WebhookVerificationInput {
  /** Corps brut de la requête, tel que reçu (avant tout parsing JSON). */
  rawBody: string | Buffer;
  /** Signature fournie par le prestataire (hex ou base64). */
  signature: string | undefined;
  /** Horodatage fourni par le prestataire (epoch seconds ou ms), si disponible. */
  timestamp?: string | number | undefined;
  /** Secret partagé propre au prestataire. */
  secret: string;
  /**
   * Schéma de calcul de la signature :
   *   - `body` : HMAC(secret, rawBody) — CinetPay, la plupart des PSP ;
   *   - `timestamp.body` : HMAC(secret, `${timestamp}.${rawBody}`) — style Stripe.
   */
  scheme?: 'body' | 'timestamp.body';
  /** Encodage de la signature attendue. */
  encoding?: 'hex' | 'base64';
  /** Fenêtre de fraîcheur en secondes (anti-rejeu). 0 = pas de contrôle. */
  toleranceSeconds?: number;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: 'signature_absente' | 'signature_invalide' | 'horodatage_absent' | 'horodatage_perime';
}

/**
 * Vérification de l'authenticité d'un webhook de paiement.
 *
 * Règles de sécurité appliquées :
 *   - HMAC-SHA256 sur le **corps brut** (jamais sur l'objet re-sérialisé, qui
 *     diffèrerait de l'octet près) ;
 *   - comparaison **à temps constant** (`timingSafeEqual`) — pas de `===` ;
 *   - contrôle de fraîcheur optionnel de l'horodatage pour bloquer le rejeu
 *     d'un webhook légitime capté puis renvoyé plus tard.
 *
 * La déduplication (un même événement livré deux fois) est gérée séparément par
 * `IdempotencyService` / la table `payment_event`.
 */
@Injectable()
export class WebhookVerifier {
  verify(input: WebhookVerificationInput): WebhookVerificationResult {
    const {
      rawBody,
      signature,
      timestamp,
      secret,
      scheme = 'body',
      encoding = 'hex',
      toleranceSeconds = 0,
    } = input;

    if (!signature) return { valid: false, reason: 'signature_absente' };

    if (toleranceSeconds > 0) {
      const freshness = this.checkFreshness(timestamp, toleranceSeconds);
      if (freshness) return { valid: false, reason: freshness };
    }

    const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    const payload =
      scheme === 'timestamp.body' ? `${String(timestamp ?? '')}.${body}` : body;

    const expected = createHmac('sha256', secret).update(payload).digest(encoding);

    if (!this.safeEqual(expected, signature.trim())) {
      return { valid: false, reason: 'signature_invalide' };
    }
    return { valid: true };
  }

  private checkFreshness(
    timestamp: string | number | undefined,
    toleranceSeconds: number,
  ): WebhookVerificationResult['reason'] | undefined {
    if (timestamp === undefined || timestamp === '') return 'horodatage_absent';
    const raw = Number(timestamp);
    if (!Number.isFinite(raw)) return 'horodatage_absent';
    // Accepte des secondes ou des millisecondes.
    const seconds = raw > 1e12 ? raw / 1000 : raw;
    const ageSeconds = Math.abs(Date.now() / 1000 - seconds);
    return ageSeconds > toleranceSeconds ? 'horodatage_perime' : undefined;
  }

  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }
}
