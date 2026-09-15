import type {
  BoostStatus,
  Commune,
  DepositState,
  DisputeStatus,
  EscrowState,
  HelpArticleCategory,
  KycDocumentType,
  KycStatus,
  ListingReportMotif,
  ListingStatus,
  LocationVenteEscrowState,
  OrganisationStatus,
  PaymentPurpose,
  PaymentStatus,
  PropertyCategory,
  PropertyType,
  SaleEscrowState,
  SalePackStatus,
  SalePackTaskStatus,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  TransactionType,
  UserRole,
  VerificationLevel,
} from './enums.js';
import { SERVICE_REQUEST_STATUS_LABEL } from './services.js';
import type { ListingSummary } from './schemas/listing.js';
import type { SearchCriteria } from './schemas/search.js';

/**
 * Libellés français canoniques partagés par l'API (textes de notification) et le
 * web/mobile (affichage). Source unique pour éviter toute divergence de vocabulaire.
 */
export const COMMUNE_LABEL: Record<Commune, string> = {
  COCODY: 'Cocody',
  YOPOUGON: 'Yopougon',
  MARCORY: 'Marcory',
  KOUMASSI: 'Koumassi',
  TREICHVILLE: 'Treichville',
  ABOBO: 'Abobo',
  ADJAME: 'Adjamé',
  PLATEAU: 'Plateau',
  PORT_BOUET: 'Port-Bouët',
  ATTECOUBE: 'Attécoubé',
  BINGERVILLE: 'Bingerville',
  SONGON: 'Songon',
  ANYAMA: 'Anyama',
};

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  LOCATION: 'Location',
  VENTE: 'Vente',
  COURTE_DUREE: 'Meublé courte durée',
  LOCATION_VENTE: 'Location-vente',
};

export const PROPERTY_CATEGORY_LABEL: Record<PropertyCategory, string> = {
  HABITATION: 'Habitation',
  TERRAIN: 'Terrain / parcelle',
  COMMERCE: 'Local commercial',
};

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  STUDIO: 'Studio',
  DEUX_PIECES: '2 pièces',
  TROIS_PIECES: '3 pièces',
  QUATRE_PIECES: '4 pièces',
  CINQ_PIECES_PLUS: '5 pièces ou plus',
  APPARTEMENT: 'Appartement',
  VILLA_BASSE: 'Villa basse',
  DUPLEX: 'Duplex',
  MAISON: 'Maison',
  COUR_COMMUNE: 'Cour commune',
  CHAMBRE_COLOCATION: 'Chambre en colocation',
  TERRAIN_NU: 'Terrain nu',
  TERRAIN_AGRICOLE: 'Terrain agricole',
  MAGASIN: 'Magasin',
  LOCAL_COMMERCIAL: 'Local commercial',
  ENTREPOT: 'Entrepôt',
};

export const DEPOSIT_STATE_LABEL: Record<DepositState, string> = {
  DETENUE: 'Détenue en séquestre',
  RESTITUEE_LOCATAIRE: 'Restituée au locataire',
  VERSEE_PROPRIETAIRE: 'Versée au propriétaire',
  PARTAGEE: 'Partagée (rétention partielle)',
  EN_LITIGE: 'En litige',
};

export const ROLE_LABEL: Record<UserRole, string> = {
  LOCATAIRE: 'Locataire',
  PROPRIETAIRE: 'Propriétaire',
  GESTIONNAIRE: 'Gestionnaire (agence)',
  ADMIN: 'Administrateur',
};

export const KYC_STATUS_LABEL: Record<KycStatus, string> = {
  NON_VERIFIE: 'Non vérifiée',
  EN_COURS: 'En cours de vérification',
  VERIFIE: 'Identité vérifiée',
  REJETE: 'Dossier rejeté',
  SUSPENDU: 'Dossier suspendu',
};

export const ORGANISATION_STATUS_LABEL: Record<OrganisationStatus, string> = {
  EN_ATTENTE: 'En attente d’agrément',
  AGREEE: 'Agréée',
  SUSPENDUE: 'Suspendue',
  REJETEE: 'Rejetée',
};

export const KYC_DOCUMENT_TYPE_LABEL: Record<KycDocumentType, string> = {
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

export const VERIFICATION_LEVEL_LABEL: Record<VerificationLevel, string> = {
  NON_VERIFIE: 'Non vérifiée',
  DOCUMENTS_VERIFIES: 'Documents vérifiés',
  PROPRIETE_VERIFIEE_SUR_PLACE: 'Propriété vérifiée sur place',
  MANDAT_AGENCE_VERIFIE: 'Mandat d’agence vérifié',
};

export const LISTING_REPORT_MOTIF_LABEL: Record<ListingReportMotif, string> = {
  BIEN_EN_LITIGE: 'Bien en litige / succession',
  PHOTOS_VOLEES: 'Photos volées / réutilisées',
  DEJA_LOUE: 'Bien déjà loué',
  FAUX_PROPRIETAIRE: 'Faux propriétaire',
  PRIX_ABUSIF: 'Prix ou conditions abusives',
  COORDONNEES_DANS_ANNONCE: 'Numéro de téléphone dans l’annonce',
  AUTRE: 'Autre',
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

export const LOCATION_VENTE_ESCROW_STATE_LABEL: Record<LocationVenteEscrowState, string> = {
  INITIEE: 'À financer',
  PAIEMENT_EN_ATTENTE: 'Paiement en cours',
  FONDS_SECURISES: 'Fonds sécurisés',
  BAIL_ACTIF: 'Bail actif — option en cours',
  OPTION_LEVEE: 'Option levée',
  ACTE_NOTARIE: 'Acte notarié constaté',
  OPTION_EXPIREE: 'Option non levée — clôturé',
  REMBOURSEMENT_LOCATAIRE: 'Remboursement en cours',
  LITIGE: 'En litige',
  CLOTUREE: 'Clôturé',
};

/**
 * `PaymentStatus` / `PaymentPurpose` arrivent en `string` brute dans les vues
 * d'API (`EscrowPaymentLine`). On expose donc `Record<string, string>` — mais on
 * vérifie au build (`satisfies`) que toutes les valeurs de l'enum sont couvertes.
 * Les consommateurs font `MAP[x] ?? x`.
 */
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  EN_ATTENTE: 'En attente',
  CONFIRME: 'Confirmé',
  ECHOUE: 'Échoué',
  REMBOURSE: 'Remboursé',
  ANNULE: 'Annulé',
} satisfies Record<PaymentStatus, string>;

export const PAYMENT_PURPOSE_LABEL: Record<string, string> = {
  DEPOT_SEQUESTRE: 'Dépôt (avance + caution + frais)',
  DEPOT_ARRHES: 'Dépôt des arrhes',
  LIBERATION_BAILLEUR: 'Versement au bailleur',
  LIBERATION_VENDEUR: 'Versement au vendeur',
  DEPOT_SEJOUR: 'Paiement du séjour',
  LIBERATION_HOTE: 'Versement à l’hôte',
  REMBOURSEMENT: 'Remboursement',
  RESTITUTION_CAUTION: 'Restitution de la caution',
  LOYER_MENSUEL: 'Loyer mensuel',
  DEBLOCAGE_CONTACT: 'Déblocage du contact',
  BOOST_ANNONCE: 'Mise en avant d’annonce',
  PACK_VENTE_SECURISEE: 'Pack vente sécurisée',
} satisfies Record<PaymentPurpose, string>;

export const HELP_CATEGORY_LABEL: Record<HelpArticleCategory, string> = {
  DEMARRAGE: 'Démarrer',
  SECURITE_FRAUDE: 'Sécurité & fraude',
  SEQUESTRE_PAIEMENT: 'Séquestre & paiement',
  ANNONCES: 'Annonces',
  LITIGES: 'Litiges',
  COMPTE_KYC: 'Compte & identité',
};

export const SUPPORT_TICKET_CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  COMPTE: 'Compte',
  ANNONCE: 'Annonce',
  PAIEMENT_SEQUESTRE: 'Paiement / séquestre',
  LITIGE: 'Litige',
  FRAUDE: 'Fraude / arnaque',
  SUGGESTION: 'Suggestion',
  AUTRE: 'Autre',
};

export const SUPPORT_TICKET_STATUS_LABEL: Record<SupportTicketStatus, string> = {
  OUVERT: 'Ouvert',
  EN_COURS: 'En cours',
  EN_ATTENTE_USAGER: 'En attente de votre réponse',
  RESOLU: 'Résolu',
  FERME: 'Fermé',
};

export const SUPPORT_TICKET_PRIORITY_LABEL: Record<SupportTicketPriority, string> = {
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

export const BOOST_STATUS_LABEL: Record<BoostStatus, string> = {
  EN_ATTENTE_PAIEMENT: 'En attente de paiement',
  ACTIF: 'Actif',
  EXPIRE: 'Expiré',
  ANNULE: 'Annulé',
};

export const SALE_PACK_STATUS_LABEL: Record<SalePackStatus, string> = {
  EN_ATTENTE_PAIEMENT: 'En attente de paiement',
  ACTIF: 'En cours de traitement',
  TERMINE: 'Terminé',
  ANNULE: 'Annulé',
};

export const SALE_PACK_TASK_STATUS_LABEL: Record<SalePackTaskStatus, string> = {
  A_FAIRE: 'À faire',
  EN_COURS: 'En cours',
  FAIT: 'Fait',
  NON_APPLICABLE: 'Non applicable',
};

/**
 * Badges de réputation affichés sur un profil. Clés libres (émises par
 * `badgesScore`), pas un enum — d'où le `Record<string, string>`.
 */
export const SCORE_BADGE_LABEL: Record<string, string> = {
  TRES_FIABLE: 'Très fiable',
  FIABLE: 'Fiable',
  A_SURVEILLER: 'À surveiller',
  IDENTITE_VERIFIEE: 'Identité vérifiée',
  AGENCE_AGREEE: 'Agence agréée',
};

// ── Formatage ───────────────────────────────────────────────────────────────

/** Montant en francs CFA, séparateurs français : `1 250 000 FCFA`. */
export function formatXOF(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

/** Date courte française : `3 sept. 2026`. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** Horodatage messagerie : `14:32` aujourd'hui, `3 sept.` sinon. */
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
  listing: Pick<
    ListingSummary,
    'transactionType' | 'loyerMensuel' | 'prixVente' | 'tarifJournee' | 'prixConvenu'
  >,
): string {
  if (listing.transactionType === 'VENTE') {
    return listing.prixVente != null ? formatXOF(listing.prixVente) : '—';
  }
  if (listing.transactionType === 'COURTE_DUREE') {
    return listing.tarifJournee != null ? `${formatXOF(listing.tarifJournee)}/nuit` : '—';
  }
  if (listing.transactionType === 'LOCATION_VENTE') {
    return listing.loyerMensuel != null
      ? `${formatXOF(listing.loyerMensuel)}/mois · option d’achat`
      : '—';
  }
  return listing.loyerMensuel != null ? `${formatXOF(listing.loyerMensuel)}/mois` : '—';
}

/** Libellés des canaux de réinitialisation de mot de passe. */
export const PASSWORD_RESET_CHANNEL_LABEL: Record<'SMS' | 'EMAIL', string> = {
  SMS: 'SMS (code à 6 chiffres)',
  EMAIL: 'E-mail (lien de réinitialisation)',
};

/**
 * Rendu d'une notification in-app (titre + texte) à partir de son `template` et
 * de son `payload`. Source unique pour le web et le mobile — l'API n'émet que des
 * `template` libres + un `payload` de valeurs affichables.
 */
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
    case 'MOT_DE_PASSE_REINITIALISE':
      return {
        titre: 'Mot de passe réinitialisé',
        texte:
          'Votre mot de passe vient d’être changé et toutes vos sessions ont été déconnectées. Si vous n’êtes pas à l’origine de cette action, contactez le support immédiatement.',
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
          (st && SERVICE_REQUEST_STATUS_LABEL[st as keyof typeof SERVICE_REQUEST_STATUS_LABEL]) ??
          'mise à jour'
        }.`,
      };
    }
    case 'SERVICE_MESSAGE':
      return {
        titre: 'Message de l’équipe services',
        texte: `Un message a été ajouté à votre demande ${String(payload.reference ?? '')}.`,
      };
    // ── Réservations courte durée (M15) ────────────────────────────────────
    case 'STAY_DEMANDE_RECUE':
      return {
        titre: 'Nouvelle demande de réservation',
        texte: 'Un voyageur souhaite réserver votre logement — acceptez ou refusez la demande.',
      };
    case 'STAY_DEMANDE_ACCEPTEE':
      return {
        titre: 'Demande acceptée',
        texte: 'Votre demande est acceptée. Payez le séjour pour confirmer la réservation.',
      };
    case 'STAY_DEMANDE_REFUSEE':
      return {
        titre: 'Demande refusée',
        texte: motif ?? 'L’hôte n’a pas donné suite à votre demande de réservation.',
      };
    case 'STAY_RESERVATION_CONFIRMEE':
      return {
        titre: 'Réservation confirmée',
        texte: 'Le voyageur a payé le séjour. Les fonds sont sécurisés par monbail.',
      };
    case 'STAY_FONDS_SECURISES':
      return {
        titre: 'Séjour confirmé',
        texte: 'Votre paiement est sécurisé. Il sera versé à l’hôte 24 h après votre arrivée.',
      };
    case 'STAY_PAIEMENT_ECHOUE':
      return {
        titre: 'Paiement du séjour échoué',
        texte: 'Le paiement n’a pas abouti. Réessayez avant l’échéance.',
      };
    case 'STAY_ARRIVEE_CONFIRMEE':
      return {
        titre: 'Arrivée confirmée',
        texte: 'Le voyageur a confirmé son arrivée. Les fonds vous seront versés sous 24 h.',
      };
    case 'STAY_FONDS_LIBERES':
      return {
        titre: 'Fonds versés',
        texte: 'Le produit du séjour vient de vous être versé.',
      };
    case 'STAY_TERMINE':
      return { titre: 'Séjour terminé', texte: 'Merci d’avoir réservé avec monbail.' };
    case 'STAY_ANNULEE_VOYAGEUR':
      return {
        titre: 'Réservation annulée',
        texte: 'Le voyageur a annulé sa réservation.',
      };
    case 'STAY_ANNULEE_HOTE':
      return {
        titre: 'Réservation annulée par l’hôte',
        texte: motif ?? 'L’hôte a annulé votre réservation. Vous êtes intégralement remboursé.',
      };
    case 'STAY_REMBOURSEMENT':
      return {
        titre: 'Remboursement en cours',
        texte: 'Votre remboursement a été initié selon la politique d’annulation.',
      };
    case 'STAY_RESERVATION_EXPIREE':
      return {
        titre: 'Réservation expirée',
        texte: 'Le délai de paiement est dépassé — les dates ont été libérées.',
      };
    case 'STAY_LITIGE_OUVERT':
      return {
        titre: 'Litige ouvert sur une réservation',
        texte: 'Un litige a été ouvert. L’équipe monbail va l’examiner.',
      };
    case 'STAY_LITIGE_A_ARBITRER':
      return {
        titre: 'Litige de séjour à arbitrer',
        texte: 'Un litige de réservation courte durée attend une décision.',
      };
    case 'STAY_ARBITRE':
      return {
        titre: 'Litige tranché',
        texte: 'L’équipe monbail a rendu sa décision sur le litige de réservation.',
      };
    case 'ADMIN_VERSEMENT_ECHEC':
      return {
        titre: 'Versement sortant en échec',
        texte:
          motif ??
          'Un virement Mobile Money n’a pas abouti. À régulariser depuis Administration › Séquestres › Versements.',
      };
    default:
      return { titre: template, texte: motif ?? '' };
  }
}

/**
 * Résumé lisible d'un jeu de critères de recherche.
 * Ex. « Location · 2 pièces · à Cocody · Angré · ≥ 2 pièces · meublé · budget 120 000 FCFA ».
 */
export function resumeCriteresRecherche(criteres: SearchCriteria): string {
  const parts: string[] = [];
  if (criteres.transactionType) parts.push(TRANSACTION_TYPE_LABEL[criteres.transactionType]);
  if (criteres.type) parts.push(PROPERTY_TYPE_LABEL[criteres.type]);
  else if (criteres.categorie) parts.push(PROPERTY_CATEGORY_LABEL[criteres.categorie]);
  if (criteres.commune) parts.push(`à ${COMMUNE_LABEL[criteres.commune]}`);
  if (criteres.quartier) parts.push(criteres.quartier);
  if (criteres.nombrePiecesMin) parts.push(`≥ ${criteres.nombrePiecesMin} pièces`);
  if (criteres.surfaceMin) parts.push(`≥ ${criteres.surfaceMin} m²`);
  if (criteres.meuble) parts.push('meublé');
  if (criteres.budget) parts.push(`budget ${criteres.budget.toLocaleString('fr-FR')} FCFA`);
  if (criteres.prixMax) parts.push(`prix ≤ ${criteres.prixMax.toLocaleString('fr-FR')} FCFA`);
  return parts.length > 0 ? parts.join(' · ') : 'Toutes les annonces';
}
