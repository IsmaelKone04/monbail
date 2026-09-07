import {
  COMMUNE_LABEL,
  PROPERTY_CATEGORY_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_TYPE_LABEL,
  type EscrowState,
  type KycStatus,
  type ListingStatus,
  type ListingSummary,
  type UserRole,
} from '@monbail/domain';

export { COMMUNE_LABEL, PROPERTY_CATEGORY_LABEL, PROPERTY_TYPE_LABEL, TRANSACTION_TYPE_LABEL };

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'brand';

export const ROLE_LABEL: Record<UserRole, string> = {
  LOCATAIRE: 'Locataire',
  PROPRIETAIRE: 'Propriétaire',
  GESTIONNAIRE: 'Gestionnaire (agence)',
  ADMIN: 'Administrateur',
};

export const KYC_LABEL: Record<KycStatus, string> = {
  NON_VERIFIE: 'Non vérifiée',
  EN_COURS: 'En cours de vérification',
  VERIFIE: 'Identité vérifiée',
  REJETE: 'Dossier rejeté',
  SUSPENDU: 'Dossier suspendu',
};

export const KYC_TONE: Record<KycStatus, Tone> = {
  NON_VERIFIE: 'neutral',
  EN_COURS: 'warning',
  VERIFIE: 'success',
  REJETE: 'danger',
  SUSPENDU: 'danger',
};

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  BROUILLON: 'Brouillon',
  EN_MODERATION: 'En modération',
  PUBLIEE: 'Publiée',
  RESERVEE: 'Réservée',
  LOUEE: 'Louée',
  LIBEREE: 'Retirée',
  SUSPENDUE: 'Suspendue',
  REJETEE: 'Rejetée',
  EN_LITIGE: 'En litige',
};

export const ESCROW_STATE_LABEL: Record<EscrowState, string> = {
  INITIEE: 'À financer',
  PAIEMENT_EN_ATTENTE: 'Paiement en cours',
  FONDS_SECURISES: 'Fonds sécurisés',
  AVANCE_LIBEREE: 'Avance libérée au bailleur',
  BAIL_ACTIF: 'Bail actif',
  REMBOURSEMENT_LOCATAIRE: 'Remboursement en cours',
  LITIGE: 'En litige',
  CLOTUREE: 'Clôturé',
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

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  EN_ATTENTE: 'En attente',
  CONFIRME: 'Confirmé',
  ECHOUE: 'Échoué',
  REMBOURSE: 'Remboursé',
  ANNULE: 'Annulé',
};

export const PAYMENT_PURPOSE_LABEL: Record<string, string> = {
  DEPOT_SEQUESTRE: 'Dépôt (avance + caution + frais)',
  DEPOT_ARRHES: 'Dépôt des arrhes',
  LIBERATION_BAILLEUR: 'Versement au bailleur',
  LIBERATION_VENDEUR: 'Versement au vendeur',
  REMBOURSEMENT: 'Remboursement',
  RESTITUTION_CAUTION: 'Restitution de la caution',
  LOYER_MENSUEL: 'Loyer mensuel',
  DEBLOCAGE_CONTACT: 'Déblocage du contact',
};

export function formatXOF(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** Horodatage court pour la messagerie : « 14:32 » aujourd'hui, « 3 sept. » sinon. */
export function formatChatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return sameDay
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

/**
 * Montant affiché d'une annonce : loyer mensuel pour une location, prix pour une
 * vente. Renvoie un tiret si le montant n'est pas renseigné.
 */
export function montantAnnonce(
  listing: Pick<ListingSummary, 'transactionType' | 'loyerMensuel' | 'prixVente'>,
): string {
  if (listing.transactionType === 'VENTE') {
    return listing.prixVente != null ? formatXOF(listing.prixVente) : '—';
  }
  return listing.loyerMensuel != null ? `${formatXOF(listing.loyerMensuel)}/mois` : '—';
}

/** Rendu d'une notification in-app : titre + texte, à partir du template et du payload. */
export function notificationTexte(
  template: string,
  payload: Record<string, unknown>,
): { titre: string; texte: string } {
  const motif = typeof payload.motif === 'string' ? payload.motif : null;
  switch (template) {
    case 'LISTING_PUBLIEE':
      return { titre: 'Annonce publiée', texte: 'Votre annonce est en ligne.' };
    case 'LISTING_REJETEE':
      return { titre: 'Annonce rejetée', texte: motif ?? 'Votre annonce n’a pas été validée.' };
    case 'LISTING_SUSPENDUE':
      return {
        titre: 'Annonce suspendue',
        texte: motif ?? 'Votre annonce a été suspendue le temps d’une vérification.',
      };
    case 'LISTING_A_EXAMINER':
      return {
        titre: 'Annonce à examiner',
        texte: `Une annonce a reçu ${String(payload.signalements ?? 'plusieurs')} signalements.`,
      };
    case 'BIENVENUE':
      return {
        titre: 'Bienvenue sur monbail',
        texte: motif ?? 'Sauvegardez une recherche pour être alerté des nouvelles annonces.',
      };
    case 'KYC_VALIDE':
      return { titre: 'Identité vérifiée', texte: 'Votre dossier KYC a été validé.' };
    case 'KYC_REJETE':
      return { titre: 'Dossier KYC rejeté', texte: motif ?? 'Votre dossier doit être corrigé.' };
    case 'RECHERCHE_ALERTE':
      return {
        titre: 'Nouvelles annonces pour votre recherche',
        texte: `${String(payload.nombre ?? 'De nouvelles')} annonce(s) correspondent à « ${String(
          payload.recherche ?? 'votre recherche',
        )} ».`,
      };
    case 'ESCROW_FONDS_SECURISES':
      return {
        titre: 'Fonds sécurisés',
        texte: 'Votre dépôt est en séquestre. Confirmez votre entrée dans les lieux le moment venu.',
      };
    case 'ESCROW_AVANCE_LIBEREE':
      return { titre: 'Avance libérée', texte: 'L’avance a été versée au bailleur.' };
    case 'ESCROW_LITIGE':
      return { titre: 'Litige ouvert', texte: motif ?? 'Un litige a été ouvert sur votre séquestre.' };
    case 'CHAT_NOUVEAU_MESSAGE':
      return { titre: 'Nouveau message', texte: 'Vous avez reçu un message dans la messagerie.' };
    default:
      return { titre: template, texte: motif ?? '' };
  }
}
