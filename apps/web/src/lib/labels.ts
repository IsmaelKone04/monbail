import {
  COMMUNE_LABEL,
  PROPERTY_CATEGORY_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_TYPE_LABEL,
  type BoostOffer,
  type BoostStatus,
  type DisputeStatus,
  type EscrowState,
  type HelpArticleCategory,
  type ReceiptType,
  type SalePackStatus,
  type SalePackTaskStatus,
  type ServiceDistance,
  type ServiceRequestStatus,
  type ServiceType,
  type KycStatus,
  type ListingReportMotif,
  type ListingStatus,
  type ListingSummary,
  type OrganisationStatus,
  type SaleEscrowState,
  type SupportTicketCategory,
  type SupportTicketPriority,
  type SupportTicketStatus,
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
    case 'SERVICE_DEMANDE_RECUE':
      return {
        titre: 'Nouvelle demande de service',
        texte: `${String(payload.reference ?? '')} — ${String(payload.type ?? 'service')} à traiter.`,
      };
    case 'SERVICE_DEMANDE_ANNULEE':
      return {
        titre: 'Demande de service annulée',
        texte: `L’usager a annulé la demande ${String(payload.reference ?? '')}.`,
      };
    case 'SERVICE_STATUT': {
      const st = typeof payload.status === 'string' ? payload.status : null;
      return {
        titre: 'Suivi de votre demande de service',
        texte: `${String(payload.reference ?? 'Votre demande')} : ${
          (st && SERVICE_REQUEST_STATUS_LABEL[st as ServiceRequestStatus]) ?? 'mise à jour'
        }.`,
      };
    }
    case 'SERVICE_MESSAGE':
      return {
        titre: 'Message de l’équipe services',
        texte: `Un message a été ajouté à votre demande ${String(payload.reference ?? '')}.`,
      };
    default:
      return { titre: template, texte: motif ?? '' };
  }
}

export function formatXOF(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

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

export const ESCROW_STATE_TONE: Record<
  EscrowState,
  'neutral' | 'success' | 'warning' | 'danger' | 'brand'
> = {
  INITIEE: 'neutral',
  PAIEMENT_EN_ATTENTE: 'warning',
  FONDS_SECURISES: 'brand',
  AVANCE_LIBEREE: 'brand',
  BAIL_ACTIF: 'success',
  REMBOURSEMENT_LOCATAIRE: 'warning',
  LITIGE: 'danger',
  CLOTUREE: 'neutral',
};

export const SALE_ESCROW_STATE_LABEL: Record<SaleEscrowState, string> = {
  INITIEE: 'À financer (arrhes)',
  ARRHES_EN_ATTENTE: 'Paiement des arrhes en cours',
  ARRHES_SECURISEES: 'Arrhes sécurisées',
  COMPROMIS_SIGNE: 'Compromis signé',
  ACTE_NOTARIE: 'Acte notarié constaté',
  FONDS_LIBERES: 'Fonds libérés au vendeur',
  ANNULEE_REMBOURSEMENT: 'Annulée — remboursement',
  LITIGE: 'En litige',
  CLOTUREE: 'Clôturé',
};

export const SALE_ESCROW_STATE_TONE: Record<
  SaleEscrowState,
  'neutral' | 'success' | 'warning' | 'danger' | 'brand'
> = {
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

export const HELP_CATEGORY_LABEL: Record<HelpArticleCategory, string> = {
  DEMARRAGE: 'Démarrer',
  SECURITE_FRAUDE: 'Sécurité & fraude',
  SEQUESTRE_PAIEMENT: 'Séquestre & paiement',
  ANNONCES: 'Annonces',
  LITIGES: 'Litiges',
  COMPTE_KYC: 'Compte & identité',
};

export const SUPPORT_CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  COMPTE: 'Compte',
  ANNONCE: 'Annonce',
  PAIEMENT_SEQUESTRE: 'Paiement / séquestre',
  LITIGE: 'Litige',
  FRAUDE: 'Fraude / arnaque',
  SUGGESTION: 'Suggestion',
  AUTRE: 'Autre',
};

export const SUPPORT_STATUS_LABEL: Record<SupportTicketStatus, string> = {
  OUVERT: 'Ouvert',
  EN_COURS: 'En cours',
  EN_ATTENTE_USAGER: 'En attente de votre réponse',
  RESOLU: 'Résolu',
  FERME: 'Fermé',
};

export const SUPPORT_STATUS_TONE: Record<SupportTicketStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'brand'> = {
  OUVERT: 'warning',
  EN_COURS: 'brand',
  EN_ATTENTE_USAGER: 'warning',
  RESOLU: 'success',
  FERME: 'neutral',
};

export const SUPPORT_PRIORITY_LABEL: Record<SupportTicketPriority, string> = {
  BASSE: 'Basse',
  NORMALE: 'Normale',
  HAUTE: 'Haute',
  URGENTE: 'Urgente',
};

export const DISPUTE_STATUS_LABEL: Record<DisputeStatus, string> = {
  OUVERT: 'Ouvert',
  INSTRUCTION: 'En médiation',
  TRANCHE: 'Tranché',
  CLOS: 'Clos',
};

export const SCORE_BADGE_LABEL: Record<string, string> = {
  TRES_FIABLE: 'Très fiable',
  FIABLE: 'Fiable',
  A_SURVEILLER: 'À surveiller',
  IDENTITE_VERIFIEE: 'Identité vérifiée',
  AGENCE_AGREEE: 'Agence agréée',
};

export const BOOST_OFFER_LABEL: Record<BoostOffer, string> = {
  REMONTEE_7J: 'Remontée en tête · 7 jours',
  MISE_EN_AVANT_14J: 'Mise en avant · 14 jours',
  URGENT_30J: 'Badge Urgent · 30 jours',
};

export const BOOST_STATUS_LABEL: Record<BoostStatus, string> = {
  EN_ATTENTE_PAIEMENT: 'En attente de paiement',
  ACTIF: 'Actif',
  EXPIRE: 'Expiré',
  ANNULE: 'Annulé',
};

export const RECEIPT_TYPE_LABEL: Record<ReceiptType, string> = {
  COMMISSION_SEQUESTRE_LOCATION: 'Commission de séquestre (location)',
  COMMISSION_SEQUESTRE_VENTE: 'Commission de séquestre (vente)',
  BOOST_ANNONCE: 'Mise en avant d’annonce',
  PACK_VENTE_SECURISEE: 'Pack vente sécurisée',
};

export const SALE_PACK_STATUS_LABEL: Record<SalePackStatus, string> = {
  EN_ATTENTE_PAIEMENT: 'En attente de paiement',
  ACTIF: 'En cours de traitement',
  TERMINE: 'Terminé',
  ANNULE: 'Annulé',
};

export const SALE_PACK_TASK_LABEL: Record<SalePackTaskStatus, string> = {
  A_FAIRE: 'À faire',
  EN_COURS: 'En cours',
  FAIT: 'Fait',
  NON_APPLICABLE: 'Non applicable',
};

// ── Place de marché de services (M11) ──────────────────────────────────────

export const SERVICE_TYPE_LABEL: Record<ServiceType, string> = {
  DEMENAGEMENT: 'Déménagement',
  MENAGE: 'Ménage',
};

export const SERVICE_REQUEST_STATUS_LABEL: Record<ServiceRequestStatus, string> = {
  NOUVELLE: 'Demande reçue',
  EN_QUALIFICATION: 'En cours de qualification',
  DEVIS_ENVOYE: 'Devis envoyé',
  PLANIFIEE: 'Intervention planifiée',
  REALISEE: 'Prestation réalisée',
  ANNULEE: 'Annulée',
};

export const SERVICE_REQUEST_STATUS_TONE: Record<
  ServiceRequestStatus,
  'neutral' | 'success' | 'warning' | 'danger' | 'brand'
> = {
  NOUVELLE: 'warning',
  EN_QUALIFICATION: 'brand',
  DEVIS_ENVOYE: 'brand',
  PLANIFIEE: 'success',
  REALISEE: 'success',
  ANNULEE: 'neutral',
};

export const SERVICE_DISTANCE_LABEL: Record<ServiceDistance, string> = {
  MEME_COMMUNE: 'Dans la même commune',
  GRAND_ABIDJAN: 'Ailleurs dans le Grand Abidjan',
  INTERIEUR_PAYS: 'Vers l’intérieur du pays',
};

/** Horodatage court pour la messagerie : « 14:32 » aujourd'hui, « 3 sept. » sinon. */
export function formatChatTime(iso: string): string {
  const d = new Date(iso);
  const auj = new Date();
  const memeJour =
    d.getFullYear() === auj.getFullYear() &&
    d.getMonth() === auj.getMonth() &&
    d.getDate() === auj.getDate();
  return memeJour
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}
