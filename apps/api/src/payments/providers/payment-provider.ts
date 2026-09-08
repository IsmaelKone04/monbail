import type { MobileMoneyOperator, PaymentPurpose, PaymentWebhookInput } from '@monbail/domain';

/** Jeton d'injection du prestataire de paiement actif (choisi par `PAYMENT_PROVIDER`). */
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export interface InitiatePaymentInput {
  /** Montant recalculé côté serveur (FCFA, entier). */
  amount: number;
  currency: string;
  operator: MobileMoneyOperator;
  /** Numéro Mobile Money du payeur (encaissement) ou du bénéficiaire (versement). */
  phone: string;
  /** Notre identifiant de `Payment` — sert de référence de rapprochement. */
  reference: string;
  purpose: PaymentPurpose;
  /** `true` pour un versement sortant (libération / remboursement) plutôt qu'un encaissement. */
  payout?: boolean;
}

export interface InitiatePaymentResult {
  /** Référence du prestataire (`providerRef`), unique, retrouvée dans le webhook. */
  providerRef: string;
  /**
   * URL de page de paiement hébergée à présenter au payeur. Renseignée par les
   * PSP à redirection (CinetPay…) ; absente pour le simulateur, qui « constate »
   * le paiement tout seul.
   */
  redirectUrl?: string;
}

export interface ParsedWebhook {
  /** La signature (schéma propre au PSP) est-elle authentique ? */
  verified: boolean;
  /** Motif si `verified` est faux (tracé, jamais renvoyé au PSP). */
  reason?: string;
  /**
   * Webhook authentique mais sans effet métier (statut non terminal du PSP,
   * accusé de réception initial…). Le service le journalise sans rien dispatcher.
   */
  ignore?: boolean;
  /** Charge normalisée au format interne, quand `verified` et exploitable. */
  payload?: PaymentWebhookInput;
}

export interface ParseWebhookInput {
  /** Corps brut de la requête, tel que reçu. */
  rawBody: string;
  /** En-têtes HTTP (clés en minuscules) — la signature du PSP y est souvent. */
  headers: Record<string, string | undefined>;
}

/**
 * Contrat d'un prestataire de paiement Mobile Money. Toute confirmation
 * (succès / échec) arrive **par webhook signé**, jamais en retour synchrone de
 * `initiate` — c'est ce que fait un PSP réel, et c'est le chemin qu'on veut
 * éprouver de bout en bout.
 *
 * Chaque PSP ayant son schéma de signature et sa charge utile, c'est le
 * prestataire — et non le service — qui **vérifie et normalise** le webhook
 * (`parseWebhook`). Le service garde le reste : déduplication, idempotence,
 * routage métier, journalisation.
 */
export interface PaymentProvider {
  readonly name: string;
  initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  parseWebhook(input: ParseWebhookInput): Promise<ParsedWebhook>;
}
