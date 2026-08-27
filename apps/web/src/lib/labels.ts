import {
  COMMUNE_LABEL,
  PROPERTY_CATEGORY_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_TYPE_LABEL,
  type KycStatus,
  type ListingReportMotif,
  type ListingStatus,
  type ListingSummary,
  type OrganisationStatus,
  type UserRole,
  type VerificationLevel,
} from '@monbail/domain';

export { COMMUNE_LABEL, PROPERTY_CATEGORY_LABEL, PROPERTY_TYPE_LABEL, TRANSACTION_TYPE_LABEL };

export const KYC_LABEL: Record<KycStatus, string> = {
  NON_VERIFIE: 'Non vérifiée',
  EN_COURS: 'En cours de vérification',
  VERIFIE: 'Identité vérifiée',
  REJETE: 'Dossier rejeté',
  SUSPENDU: 'Dossier suspendu',
};

export const KYC_TONE: Record<KycStatus, 'neutral' | 'success' | 'warning' | 'danger'> = {
  NON_VERIFIE: 'neutral',
  EN_COURS: 'warning',
  VERIFIE: 'success',
  REJETE: 'danger',
  SUSPENDU: 'danger',
};

export const ROLE_LABEL: Record<UserRole, string> = {
  LOCATAIRE: 'Locataire',
  PROPRIETAIRE: 'Propriétaire',
  GESTIONNAIRE: 'Gestionnaire (agence)',
  ADMIN: 'Administrateur',
};

export const ORG_LABEL: Record<OrganisationStatus, string> = {
  EN_ATTENTE: 'En attente d’agrément',
  AGREEE: 'Agréée',
  SUSPENDUE: 'Suspendue',
  REJETEE: 'Rejetée',
};

export const DOC_LABEL: Record<string, string> = {
  CNI_RECTO: 'CNI — recto',
  CNI_VERSO: 'CNI — verso',
  PASSEPORT: 'Passeport',
  SELFIE: 'Selfie',
  TITRE_PROPRIETE: 'Titre de propriété',
  ATTESTATION_VILLAGEOISE: 'Attestation villageoise',
  MANDAT_GESTION: 'Mandat de gestion',
  RCCM: 'Registre du commerce (RCCM)',
  AGREMENT: 'Agrément',
  CARTE_PRO: 'Carte professionnelle',
  ATTESTATION_FISCALE: 'Attestation fiscale',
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

export const LISTING_STATUS_TONE: Record<
  ListingStatus,
  'neutral' | 'success' | 'warning' | 'danger' | 'brand'
> = {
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

export const VERIF_LABEL: Record<VerificationLevel, string> = {
  NON_VERIFIE: 'Non vérifiée',
  DOCUMENTS_VERIFIES: 'Documents vérifiés',
  PROPRIETE_VERIFIEE_SUR_PLACE: 'Propriété vérifiée sur place',
  MANDAT_AGENCE_VERIFIE: 'Mandat d’agence vérifié',
};

export const REPORT_MOTIF_LABEL: Record<ListingReportMotif, string> = {
  BIEN_EN_LITIGE: 'Bien en litige / succession',
  PHOTOS_VOLEES: 'Photos volées / réutilisées',
  DEJA_LOUE: 'Bien déjà loué',
  FAUX_PROPRIETAIRE: 'Faux propriétaire',
  PRIX_ABUSIF: 'Prix ou conditions abusives',
  COORDONNEES_DANS_ANNONCE: 'Numéro de téléphone dans l’annonce',
  AUTRE: 'Autre',
};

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
      return {
        titre: 'Annonce rejetée',
        texte: motif ?? 'Votre annonce n’a pas été validée.',
      };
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
    default:
      return { titre: template, texte: motif ?? '' };
  }
}

export function formatXOF(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} FCFA`;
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

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
