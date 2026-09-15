import type {
  EscrowState,
  KycStatus,
  ListingStatus,
  LocationVenteEscrowState,
  ReservationStatus,
  SaleEscrowState,
  ServiceRequestStatus,
  SupportTicketStatus,
} from '@monbail/domain';

/**
 * Libellés et formatage : **source unique dans `@monbail/domain`**
 * (`packages/domain/src/labels.ts`), partagés avec l'API et le mobile. Ce
 * fichier ne fait que les ré-exporter (avec les noms historiques du web) et
 * ajouter les **tonalités de badges**, qui sont propres à la charte du client.
 */
export {
  COMMUNE_LABEL,
  PROPERTY_CATEGORY_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_TYPE_LABEL,
  ROLE_LABEL,
  KYC_STATUS_LABEL as KYC_LABEL,
  ORGANISATION_STATUS_LABEL as ORG_LABEL,
  KYC_DOCUMENT_TYPE_LABEL as DOC_LABEL,
  LISTING_STATUS_LABEL,
  VERIFICATION_LEVEL_LABEL as VERIF_LABEL,
  LISTING_REPORT_MOTIF_LABEL as REPORT_MOTIF_LABEL,
  ESCROW_STATE_LABEL,
  SALE_ESCROW_STATE_LABEL,
  LOCATION_VENTE_ESCROW_STATE_LABEL,
  RESERVATION_STATUS_LABEL,
  CANCELLATION_POLICY_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_PURPOSE_LABEL,
  HELP_CATEGORY_LABEL,
  SUPPORT_TICKET_CATEGORY_LABEL as SUPPORT_CATEGORY_LABEL,
  SUPPORT_TICKET_STATUS_LABEL as SUPPORT_STATUS_LABEL,
  SUPPORT_TICKET_PRIORITY_LABEL as SUPPORT_PRIORITY_LABEL,
  DISPUTE_STATUS_LABEL,
  SCORE_BADGE_LABEL,
  BOOST_OFFER_LABEL,
  BOOST_STATUS_LABEL,
  RECEIPT_TYPE_LABEL,
  SALE_PACK_STATUS_LABEL,
  SALE_PACK_TASK_STATUS_LABEL as SALE_PACK_TASK_LABEL,
  SERVICE_TYPE_LABEL,
  SERVICE_REQUEST_STATUS_LABEL,
  SERVICE_DISTANCE_LABEL,
  formatXOF,
  formatDate,
  formatChatTime,
  montantAnnonce,
  notificationTexte,
} from '@monbail/domain';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'brand';

export const KYC_TONE: Record<KycStatus, Tone> = {
  NON_VERIFIE: 'neutral',
  EN_COURS: 'warning',
  VERIFIE: 'success',
  REJETE: 'danger',
  SUSPENDU: 'danger',
};

export const LISTING_STATUS_TONE: Record<ListingStatus, Tone> = {
  BROUILLON: 'neutral',
  EN_MODERATION: 'warning',
  PUBLIEE: 'success',
  RESERVEE: 'brand',
  LOUEE: 'brand',
  LIBEREE: 'neutral',
  SUSPENDUE: 'danger',
  REJETEE: 'danger',
  EN_LITIGE: 'danger',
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

export const SALE_ESCROW_STATE_TONE: Record<SaleEscrowState, Tone> = {
  INITIEE: 'neutral',
  ARRHES_EN_ATTENTE: 'warning',
  ARRHES_SECURISEES: 'brand',
  COMPROMIS_SIGNE: 'brand',
  ACTE_NOTARIE: 'brand',
  FONDS_LIBERES: 'success',
  ANNULEE_REMBOURSEMENT: 'warning',
  LITIGE: 'danger',
  CLOTUREE: 'neutral',
};

export const LOCATION_VENTE_ESCROW_STATE_TONE: Record<LocationVenteEscrowState, Tone> = {
  INITIEE: 'neutral',
  PAIEMENT_EN_ATTENTE: 'warning',
  FONDS_SECURISES: 'brand',
  BAIL_ACTIF: 'success',
  OPTION_LEVEE: 'brand',
  ACTE_NOTARIE: 'success',
  OPTION_EXPIREE: 'neutral',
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

export const SUPPORT_STATUS_TONE: Record<SupportTicketStatus, Tone> = {
  OUVERT: 'warning',
  EN_COURS: 'brand',
  EN_ATTENTE_USAGER: 'warning',
  RESOLU: 'success',
  FERME: 'neutral',
};

export const SERVICE_REQUEST_STATUS_TONE: Record<ServiceRequestStatus, Tone> = {
  NOUVELLE: 'warning',
  EN_QUALIFICATION: 'brand',
  DEVIS_ENVOYE: 'brand',
  PLANIFIEE: 'success',
  REALISEE: 'success',
  ANNULEE: 'neutral',
};
