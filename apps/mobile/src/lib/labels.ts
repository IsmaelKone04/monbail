import type { EscrowState, KycStatus, ReservationStatus } from '@monbail/domain';

/**
 * Libellés et formatage : **source unique dans `@monbail/domain`**
 * (`packages/domain/src/labels.ts`), partagés avec l'API et le web. Ce fichier
 * ne fait que les ré-exporter et ajouter le type `Tone` + les tonalités de
 * badges, propres à la charte mobile.
 */
export {
  COMMUNE_LABEL,
  PROPERTY_CATEGORY_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_TYPE_LABEL,
  ROLE_LABEL,
  KYC_STATUS_LABEL as KYC_LABEL,
  LISTING_STATUS_LABEL,
  ESCROW_STATE_LABEL,
  RESERVATION_STATUS_LABEL,
  CANCELLATION_POLICY_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_PURPOSE_LABEL,
  formatXOF,
  formatDate,
  formatChatTime,
  montantAnnonce,
  notificationTexte,
} from '@monbail/domain';

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'brand';

export const KYC_TONE: Record<KycStatus, Tone> = {
  NON_VERIFIE: 'neutral',
  EN_COURS: 'warning',
  VERIFIE: 'success',
  REJETE: 'danger',
  SUSPENDU: 'danger',
};

export const ESCROW_STATE_TONE: Record<EscrowState, Tone> = {
  INITIEE: 'neutral',
  PAIEMENT_EN_ATTENTE: 'warning',
  FONDS_SECURISES: 'brand',
  AVANCE_LIBEREE: 'brand',
  BAIL_ACTIF: 'success',
  REMBOURSEMENT_LOCATAIRE: 'warning',
  LITIGE: 'danger',
  CLOTUREE: 'neutral',
};

export const RESERVATION_STATUS_TONE: Record<ReservationStatus, Tone> = {
  DEMANDE: 'warning',
  ACCEPTEE: 'warning',
  REFUSEE: 'neutral',
  EXPIREE: 'neutral',
  CONFIRMEE: 'brand',
  EN_COURS: 'brand',
  TERMINEE: 'success',
  ANNULEE_VOYAGEUR: 'neutral',
  ANNULEE_HOTE: 'danger',
};
