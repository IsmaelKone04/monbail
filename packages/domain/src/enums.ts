/**
 * Énumérations métier partagées entre l'API, le web et le mobile.
 * Les valeurs sont stables : elles sont persistées en base et exposées par l'API.
 */

export const UserRole = {
  LOCATAIRE: 'LOCATAIRE',
  PROPRIETAIRE: 'PROPRIETAIRE',
  GESTIONNAIRE: 'GESTIONNAIRE',
  ADMIN: 'ADMIN',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/** Statut du parcours de vérification d'identité (KYC). */
export const KycStatus = {
  NON_VERIFIE: 'NON_VERIFIE',
  EN_COURS: 'EN_COURS',
  VERIFIE: 'VERIFIE',
  REJETE: 'REJETE',
  SUSPENDU: 'SUSPENDU',
} as const;
export type KycStatus = (typeof KycStatus)[keyof typeof KycStatus];

export const KycDocumentType = {
  CNI_RECTO: 'CNI_RECTO',
  CNI_VERSO: 'CNI_VERSO',
  PASSEPORT: 'PASSEPORT',
  SELFIE: 'SELFIE',
  TITRE_PROPRIETE: 'TITRE_PROPRIETE',
  ATTESTATION_VILLAGEOISE: 'ATTESTATION_VILLAGEOISE',
  MANDAT_GESTION: 'MANDAT_GESTION',
  RCCM: 'RCCM',
  AGREMENT: 'AGREMENT',
  CARTE_PRO: 'CARTE_PRO',
  ATTESTATION_FISCALE: 'ATTESTATION_FISCALE',
} as const;
export type KycDocumentType = (typeof KycDocumentType)[keyof typeof KycDocumentType];

export const KycDocumentStatus = {
  EN_ATTENTE: 'EN_ATTENTE',
  VALIDE: 'VALIDE',
  REJETE: 'REJETE',
} as const;
export type KycDocumentStatus = (typeof KycDocumentStatus)[keyof typeof KycDocumentStatus];

/** Statut d'une agence immobilière dans le parcours d'agrément. */
export const OrganisationStatus = {
  EN_ATTENTE: 'EN_ATTENTE',
  AGREEE: 'AGREEE',
  SUSPENDUE: 'SUSPENDUE',
  REJETEE: 'REJETEE',
} as const;
export type OrganisationStatus = (typeof OrganisationStatus)[keyof typeof OrganisationStatus];

export const OrganisationRole = {
  PROPRIETAIRE_ORG: 'PROPRIETAIRE_ORG',
  AGENT: 'AGENT',
  COMPTABLE: 'COMPTABLE',
} as const;
export type OrganisationRole = (typeof OrganisationRole)[keyof typeof OrganisationRole];

/**
 * Preuve de rattachement d'un bien à une adresse physique réelle.
 * Au moins une est exigée à la publication — sauf dans un quartier non desservi
 * par la CIE/SODECI, où l'adresse déclarée + la géolocalisation précise suffisent.
 */
export const RattachementType = {
  COMPTEUR_CIE: 'COMPTEUR_CIE',
  COMPTEUR_SODECI: 'COMPTEUR_SODECI',
  REFERENCE_FONCIERE: 'REFERENCE_FONCIERE',
} as const;
export type RattachementType = (typeof RattachementType)[keyof typeof RattachementType];

/** Motif d'un signalement communautaire d'annonce. */
export const ListingReportMotif = {
  BIEN_EN_LITIGE: 'BIEN_EN_LITIGE',
  PHOTOS_VOLEES: 'PHOTOS_VOLEES',
  DEJA_LOUE: 'DEJA_LOUE',
  FAUX_PROPRIETAIRE: 'FAUX_PROPRIETAIRE',
  PRIX_ABUSIF: 'PRIX_ABUSIF',
  COORDONNEES_DANS_ANNONCE: 'COORDONNEES_DANS_ANNONCE',
  AUTRE: 'AUTRE',
} as const;
export type ListingReportMotif = (typeof ListingReportMotif)[keyof typeof ListingReportMotif];

export const ReportStatus = {
  OUVERT: 'OUVERT',
  EN_EXAMEN: 'EN_EXAMEN',
  FONDE: 'FONDE',
  NON_FONDE: 'NON_FONDE',
} as const;
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

/** Niveau de vérification affiché sur une annonce. */
export const VerificationLevel = {
  NON_VERIFIE: 'NON_VERIFIE',
  DOCUMENTS_VERIFIES: 'DOCUMENTS_VERIFIES',
  PROPRIETE_VERIFIEE_SUR_PLACE: 'PROPRIETE_VERIFIEE_SUR_PLACE',
  MANDAT_AGENCE_VERIFIE: 'MANDAT_AGENCE_VERIFIE',
} as const;
export type VerificationLevel = (typeof VerificationLevel)[keyof typeof VerificationLevel];

/** Cycle de vie d'une annonce. */
export const ListingStatus = {
  BROUILLON: 'BROUILLON',
  EN_MODERATION: 'EN_MODERATION',
  PUBLIEE: 'PUBLIEE',
  RESERVEE: 'RESERVEE',
  LOUEE: 'LOUEE',
  LIBEREE: 'LIBEREE',
  SUSPENDUE: 'SUSPENDUE',
  REJETEE: 'REJETEE',
  EN_LITIGE: 'EN_LITIGE',
} as const;
export type ListingStatus = (typeof ListingStatus)[keyof typeof ListingStatus];

/**
 * Nature de la transaction proposée sur une annonce.
 * Une annonce = une seule transaction ; un bien proposé à la fois à la location et
 * à la vente donne lieu à deux annonces distinctes.
 */
export const TransactionType = {
  LOCATION: 'LOCATION',
  VENTE: 'VENTE',
  /**
   * Location meublée de courte durée (résidence, appartement, chambre d'hôte) :
   * tarif à la journée, règlement intérieur, heures d'arrivée / départ, **sans
   * caution** — fonctionnement de type hôtel. Réservation par dates via le module
   * `reservations`, séquestre dédié `ShortStayEscrow`.
   */
  COURTE_DUREE: 'COURTE_DUREE',
  /**
   * Bail avec option d'achat (« rent-to-own ») : loyer mensuel classique
   * (`loyerMensuel`, avance, caution réutilisés tels quels), dont une part
   * disclosée de chaque mensualité est créditée vers un prix d'achat convenu
   * (`prixConvenu`). L'acheteur-locataire dispose de `dureeOptionMois` pour
   * lever l'option ; le crédit accumulé est alors versé au vendeur à l'acte
   * notarié, sinon **acquis au bailleur** (non remboursé) à l'expiration ou en
   * cas d'annulation. Séquestre dédié `LocationVenteTransaction`.
   */
  LOCATION_VENTE: 'LOCATION_VENTE',
} as const;
export type TransactionType = (typeof TransactionType)[keyof typeof TransactionType];

/**
 * Politique d'annulation d'une réservation courte durée, choisie par l'hôte au
 * dépôt de l'annonce. Détermine le barème de remboursement du voyageur selon le
 * délai restant avant l'arrivée (voir `politiqueRemboursement`).
 */
export const CancellationPolicy = {
  FLEXIBLE: 'FLEXIBLE',
  MODEREE: 'MODEREE',
  STRICTE: 'STRICTE',
} as const;
export type CancellationPolicy =
  (typeof CancellationPolicy)[keyof typeof CancellationPolicy];

/** Cycle de vie d'une demande de réservation courte durée. */
export const ReservationStatus = {
  /** Demande envoyée, en attente de la décision de l'hôte. */
  DEMANDE: 'DEMANDE',
  /** Acceptée par l'hôte — en attente du paiement du voyageur. */
  ACCEPTEE: 'ACCEPTEE',
  /** Refusée par l'hôte. */
  REFUSEE: 'REFUSEE',
  /** Non payée dans le délai imparti après acceptation. */
  EXPIREE: 'EXPIREE',
  /** Payée, fonds sécurisés — le séjour est garanti. */
  CONFIRMEE: 'CONFIRMEE',
  /** Le voyageur est arrivé (arrivée confirmée). */
  EN_COURS: 'EN_COURS',
  /** Séjour terminé, fonds libérés à l'hôte. */
  TERMINEE: 'TERMINEE',
  /** Annulée par le voyageur (barème de remboursement appliqué). */
  ANNULEE_VOYAGEUR: 'ANNULEE_VOYAGEUR',
  /** Annulée par l'hôte (remboursement intégral du voyageur). */
  ANNULEE_HOTE: 'ANNULEE_HOTE',
} as const;
export type ReservationStatus =
  (typeof ReservationStatus)[keyof typeof ReservationStatus];

/**
 * Grande famille de bien. Détermine les règles de saisie (pièces, meublé,
 * surface) et la segmentation du baromètre.
 */
export const PropertyCategory = {
  HABITATION: 'HABITATION',
  TERRAIN: 'TERRAIN',
  COMMERCE: 'COMMERCE',
} as const;
export type PropertyCategory = (typeof PropertyCategory)[keyof typeof PropertyCategory];

export const PropertyType = {
  // Habitation
  STUDIO: 'STUDIO',
  DEUX_PIECES: 'DEUX_PIECES',
  TROIS_PIECES: 'TROIS_PIECES',
  QUATRE_PIECES: 'QUATRE_PIECES',
  CINQ_PIECES_PLUS: 'CINQ_PIECES_PLUS',
  APPARTEMENT: 'APPARTEMENT',
  VILLA_BASSE: 'VILLA_BASSE',
  DUPLEX: 'DUPLEX',
  MAISON: 'MAISON',
  COUR_COMMUNE: 'COUR_COMMUNE',
  CHAMBRE_COLOCATION: 'CHAMBRE_COLOCATION',
  // Terrain
  TERRAIN_NU: 'TERRAIN_NU',
  TERRAIN_AGRICOLE: 'TERRAIN_AGRICOLE',
  // Commerce
  MAGASIN: 'MAGASIN',
  LOCAL_COMMERCIAL: 'LOCAL_COMMERCIAL',
  ENTREPOT: 'ENTREPOT',
} as const;
export type PropertyType = (typeof PropertyType)[keyof typeof PropertyType];

/**
 * Communes du Grand Abidjan couvertes par le MVP.
 * Utilisées pour le filtre de recherche et l'agrégation du baromètre.
 */
export const Commune = {
  COCODY: 'COCODY',
  YOPOUGON: 'YOPOUGON',
  MARCORY: 'MARCORY',
  KOUMASSI: 'KOUMASSI',
  TREICHVILLE: 'TREICHVILLE',
  ABOBO: 'ABOBO',
  ADJAME: 'ADJAME',
  PLATEAU: 'PLATEAU',
  PORT_BOUET: 'PORT_BOUET',
  ATTECOUBE: 'ATTECOUBE',
  BINGERVILLE: 'BINGERVILLE',
  SONGON: 'SONGON',
  ANYAMA: 'ANYAMA',
} as const;
export type Commune = (typeof Commune)[keyof typeof Commune];

/**
 * Machine à états du séquestre (escrow).
 * Voir `escrow-state-machine.ts` pour les transitions autorisées.
 */
export const EscrowState = {
  INITIEE: 'INITIEE',
  PAIEMENT_EN_ATTENTE: 'PAIEMENT_EN_ATTENTE',
  FONDS_SECURISES: 'FONDS_SECURISES',
  AVANCE_LIBEREE: 'AVANCE_LIBEREE',
  BAIL_ACTIF: 'BAIL_ACTIF',
  REMBOURSEMENT_LOCATAIRE: 'REMBOURSEMENT_LOCATAIRE',
  LITIGE: 'LITIGE',
  CLOTUREE: 'CLOTUREE',
} as const;
export type EscrowState = (typeof EscrowState)[keyof typeof EscrowState];

export const PaymentStatus = {
  EN_ATTENTE: 'EN_ATTENTE',
  CONFIRME: 'CONFIRME',
  ECHOUE: 'ECHOUE',
  REMBOURSE: 'REMBOURSE',
  ANNULE: 'ANNULE',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PaymentPurpose = {
  DEBLOCAGE_CONTACT: 'DEBLOCAGE_CONTACT',
  DEPOT_SEQUESTRE: 'DEPOT_SEQUESTRE',
  LOYER_MENSUEL: 'LOYER_MENSUEL',
  LIBERATION_BAILLEUR: 'LIBERATION_BAILLEUR',
  REMBOURSEMENT: 'REMBOURSEMENT',
  RESTITUTION_CAUTION: 'RESTITUTION_CAUTION',
  DEPOT_ARRHES: 'DEPOT_ARRHES',
  LIBERATION_VENDEUR: 'LIBERATION_VENDEUR',
  /** Paiement du séjour courte durée par le voyageur (encaissement en séquestre). */
  DEPOT_SEJOUR: 'DEPOT_SEJOUR',
  /** Versement du produit du séjour à l'hôte, à l'arrivée du voyageur. */
  LIBERATION_HOTE: 'LIBERATION_HOTE',
  BOOST_ANNONCE: 'BOOST_ANNONCE',
  PACK_VENTE_SECURISEE: 'PACK_VENTE_SECURISEE',
} as const;
export type PaymentPurpose = (typeof PaymentPurpose)[keyof typeof PaymentPurpose];

/**
 * Comptes du grand livre (`ledger_entry`). Chaque mouvement d'argent est une
 * paire d'écritures équilibrées entre deux de ces comptes (double entrée).
 *   - `PSP` : le prestataire Mobile Money (entrée/sortie du système) ;
 *   - `SEQUESTRE` : les fonds détenus par monbail pour le compte des parties ;
 *   - `LOCATAIRE` / `BAILLEUR` / `ACHETEUR` / `VENDEUR` : les parties ;
 *   - `COMMISSION_MONBAIL` : le produit de monbail ;
 *   - `FONDS_GARANTIE` : la réserve d'indemnisation des victimes de fraude.
 */
export const LedgerAccount = {
  PSP: 'PSP',
  SEQUESTRE: 'SEQUESTRE',
  LOCATAIRE: 'LOCATAIRE',
  BAILLEUR: 'BAILLEUR',
  ACHETEUR: 'ACHETEUR',
  VENDEUR: 'VENDEUR',
  /** Voyageur d'une réservation courte durée (équivalent du locataire). */
  VOYAGEUR: 'VOYAGEUR',
  /** Hôte d'une réservation courte durée (équivalent du bailleur). */
  HOTE: 'HOTE',
  COMMISSION_MONBAIL: 'COMMISSION_MONBAIL',
  FONDS_GARANTIE: 'FONDS_GARANTIE',
} as const;
export type LedgerAccount = (typeof LedgerAccount)[keyof typeof LedgerAccount];

export const LedgerDirection = {
  DEBIT: 'DEBIT',
  CREDIT: 'CREDIT',
} as const;
export type LedgerDirection = (typeof LedgerDirection)[keyof typeof LedgerDirection];

/**
 * Machine à états du séquestre de **vente** — flux distinct de la location.
 * Voir `sale-escrow-state-machine.ts`. Les arrhes sécurisent l'engagement ;
 * la libération des fonds au vendeur est adossée à la signature de l'acte
 * notarié, constatée par un administrateur.
 */
export const SaleEscrowState = {
  INITIEE: 'INITIEE',
  ARRHES_EN_ATTENTE: 'ARRHES_EN_ATTENTE',
  ARRHES_SECURISEES: 'ARRHES_SECURISEES',
  COMPROMIS_SIGNE: 'COMPROMIS_SIGNE',
  ACTE_NOTARIE: 'ACTE_NOTARIE',
  FONDS_LIBERES: 'FONDS_LIBERES',
  ANNULEE_REMBOURSEMENT: 'ANNULEE_REMBOURSEMENT',
  LITIGE: 'LITIGE',
  CLOTUREE: 'CLOTUREE',
} as const;
export type SaleEscrowState = (typeof SaleEscrowState)[keyof typeof SaleEscrowState];

/**
 * Machine à états du séquestre **courte durée** — flux distinct de la location
 * longue et de la vente. Pas de caution : le voyageur dépose le montant du
 * séjour, les fonds sont libérés à l'hôte 24 h après l'arrivée confirmée sans
 * litige. Voir `short-stay-escrow-state-machine.ts`.
 */
export const ShortStayEscrowState = {
  INITIEE: 'INITIEE',
  PAIEMENT_EN_ATTENTE: 'PAIEMENT_EN_ATTENTE',
  FONDS_SECURISES: 'FONDS_SECURISES',
  SEJOUR_EN_COURS: 'SEJOUR_EN_COURS',
  FONDS_LIBERES: 'FONDS_LIBERES',
  ANNULATION_REMBOURSEMENT: 'ANNULATION_REMBOURSEMENT',
  LITIGE: 'LITIGE',
  CLOTUREE: 'CLOTUREE',
} as const;
export type ShortStayEscrowState =
  (typeof ShortStayEscrowState)[keyof typeof ShortStayEscrowState];

/**
 * Machine à états du séquestre **location-vente** — flux distinct des trois
 * autres. Entrée dans les lieux adossée à la location classique (avance,
 * caution) ; sortie adossée à la vente (acte notarié constaté par un admin).
 * Entre les deux, `BAIL_ACTIF` héberge les échéances mensuelles qui accumulent
 * le crédit-achat, sans changer d'état. Voir `location-vente-escrow-state-machine.ts`.
 */
export const LocationVenteEscrowState = {
  INITIEE: 'INITIEE',
  PAIEMENT_EN_ATTENTE: 'PAIEMENT_EN_ATTENTE',
  FONDS_SECURISES: 'FONDS_SECURISES',
  BAIL_ACTIF: 'BAIL_ACTIF',
  OPTION_LEVEE: 'OPTION_LEVEE',
  ACTE_NOTARIE: 'ACTE_NOTARIE',
  OPTION_EXPIREE: 'OPTION_EXPIREE',
  REMBOURSEMENT_LOCATAIRE: 'REMBOURSEMENT_LOCATAIRE',
  LITIGE: 'LITIGE',
  CLOTUREE: 'CLOTUREE',
} as const;
export type LocationVenteEscrowState =
  (typeof LocationVenteEscrowState)[keyof typeof LocationVenteEscrowState];

export const MobileMoneyOperator = {
  ORANGE: 'ORANGE',
  MTN: 'MTN',
  MOOV: 'MOOV',
  WAVE: 'WAVE',
} as const;
export type MobileMoneyOperator = (typeof MobileMoneyOperator)[keyof typeof MobileMoneyOperator];

/**
 * État de la caution une fois le bail actif. Aligné à l'octet près sur l'enum
 * Prisma `DepositState` (correction C3) : la caution est **détenue** en
 * séquestre, puis **restituée au locataire**, **versée au propriétaire**,
 * **partagée** entre les deux (rétention partielle pour dégâts) ou gelée
 * **en litige**.
 */
export const DepositState = {
  DETENUE: 'DETENUE',
  RESTITUEE_LOCATAIRE: 'RESTITUEE_LOCATAIRE',
  VERSEE_PROPRIETAIRE: 'VERSEE_PROPRIETAIRE',
  PARTAGEE: 'PARTAGEE',
  EN_LITIGE: 'EN_LITIGE',
} as const;
export type DepositState = (typeof DepositState)[keyof typeof DepositState];

/** Statut du parcours d'un litige de séquestre. */
export const DisputeStatus = {
  OUVERT: 'OUVERT',
  INSTRUCTION: 'INSTRUCTION',
  TRANCHE: 'TRANCHE',
  CLOS: 'CLOS',
} as const;
export type DisputeStatus = (typeof DisputeStatus)[keyof typeof DisputeStatus];

// ── Confiance & support (M8) ─────────────────────────────────────────────────

export const HelpArticleCategory = {
  DEMARRAGE: 'DEMARRAGE',
  SECURITE_FRAUDE: 'SECURITE_FRAUDE',
  SEQUESTRE_PAIEMENT: 'SEQUESTRE_PAIEMENT',
  ANNONCES: 'ANNONCES',
  LITIGES: 'LITIGES',
  COMPTE_KYC: 'COMPTE_KYC',
} as const;
export type HelpArticleCategory =
  (typeof HelpArticleCategory)[keyof typeof HelpArticleCategory];

export const SupportTicketCategory = {
  COMPTE: 'COMPTE',
  ANNONCE: 'ANNONCE',
  PAIEMENT_SEQUESTRE: 'PAIEMENT_SEQUESTRE',
  LITIGE: 'LITIGE',
  FRAUDE: 'FRAUDE',
  SUGGESTION: 'SUGGESTION',
  AUTRE: 'AUTRE',
} as const;
export type SupportTicketCategory =
  (typeof SupportTicketCategory)[keyof typeof SupportTicketCategory];

export const SupportTicketStatus = {
  OUVERT: 'OUVERT',
  EN_COURS: 'EN_COURS',
  EN_ATTENTE_USAGER: 'EN_ATTENTE_USAGER',
  RESOLU: 'RESOLU',
  FERME: 'FERME',
} as const;
export type SupportTicketStatus =
  (typeof SupportTicketStatus)[keyof typeof SupportTicketStatus];

export const SupportTicketPriority = {
  BASSE: 'BASSE',
  NORMALE: 'NORMALE',
  HAUTE: 'HAUTE',
  URGENTE: 'URGENTE',
} as const;
export type SupportTicketPriority =
  (typeof SupportTicketPriority)[keyof typeof SupportTicketPriority];

// ── Monétisation (M9) ────────────────────────────────────────────────────────

export const BoostOffer = {
  REMONTEE_7J: 'REMONTEE_7J',
  MISE_EN_AVANT_14J: 'MISE_EN_AVANT_14J',
  URGENT_30J: 'URGENT_30J',
} as const;
export type BoostOffer = (typeof BoostOffer)[keyof typeof BoostOffer];

export const BoostStatus = {
  EN_ATTENTE_PAIEMENT: 'EN_ATTENTE_PAIEMENT',
  ACTIF: 'ACTIF',
  EXPIRE: 'EXPIRE',
  ANNULE: 'ANNULE',
} as const;
export type BoostStatus = (typeof BoostStatus)[keyof typeof BoostStatus];

export const SalePackStatus = {
  EN_ATTENTE_PAIEMENT: 'EN_ATTENTE_PAIEMENT',
  ACTIF: 'ACTIF',
  TERMINE: 'TERMINE',
  ANNULE: 'ANNULE',
} as const;
export type SalePackStatus = (typeof SalePackStatus)[keyof typeof SalePackStatus];

export const SalePackTaskStatus = {
  A_FAIRE: 'A_FAIRE',
  EN_COURS: 'EN_COURS',
  FAIT: 'FAIT',
  NON_APPLICABLE: 'NON_APPLICABLE',
} as const;
export type SalePackTaskStatus =
  (typeof SalePackTaskStatus)[keyof typeof SalePackTaskStatus];

export const ReceiptType = {
  COMMISSION_SEQUESTRE_LOCATION: 'COMMISSION_SEQUESTRE_LOCATION',
  COMMISSION_SEQUESTRE_VENTE: 'COMMISSION_SEQUESTRE_VENTE',
  COMMISSION_SEQUESTRE_LOCATION_VENTE: 'COMMISSION_SEQUESTRE_LOCATION_VENTE',
  BOOST_ANNONCE: 'BOOST_ANNONCE',
  PACK_VENTE_SECURISEE: 'PACK_VENTE_SECURISEE',
} as const;
export type ReceiptType = (typeof ReceiptType)[keyof typeof ReceiptType];

export const ScoreEventReason = {
  KYC_VERIFIE: 'KYC_VERIFIE',
  ANCIENNETE: 'ANCIENNETE',
  TRANSACTION_ABOUTIE: 'TRANSACTION_ABOUTIE',
  LITIGE_PERDU: 'LITIGE_PERDU',
  LITIGE_GAGNE: 'LITIGE_GAGNE',
  SIGNALEMENT_FONDE: 'SIGNALEMENT_FONDE',
  MESSAGE_MASQUE: 'MESSAGE_MASQUE',
  REACTIVITE_CHAT: 'REACTIVITE_CHAT',
  ANNONCE_VERIFIEE_SUR_PLACE: 'ANNONCE_VERIFIEE_SUR_PLACE',
  AJUSTEMENT_ADMIN: 'AJUSTEMENT_ADMIN',
} as const;
export type ScoreEventReason =
  (typeof ScoreEventReason)[keyof typeof ScoreEventReason];
