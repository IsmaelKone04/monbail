import type { MobileMoneyOperator, PaymentPurpose } from '@monbail/domain';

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
  /** Référence du prestataire (`providerRef`), unique. */
  providerRef: string;
}

/**
 * Contrat d'un prestataire de paiement Mobile Money. Toute confirmation
 * (succès / échec) arrive **par webhook signé**, jamais en retour synchrone de
 * `initiate` — c'est ce que fait un PSP réel, et c'est le chemin qu'on veut
 * éprouver de bout en bout.
 */
export interface PaymentProvider {
  readonly name: string;
  initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
}
