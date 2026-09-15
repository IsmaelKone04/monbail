/** Constantes métier partagées. Devise unique : franc CFA (XOF), sans décimales. */

export const CURRENCY = 'XOF' as const;

/**
 * Loi n°2019-576 du 26 juin 2019 relative au bail à usage d'habitation.
 * Plafonds appliqués à la publication d'une annonce et dans le bail généré.
 */
export const LEGAL = {
  /** Avance de loyer maximale, en nombre de mois. */
  MAX_AVANCE_MOIS: 2,
  /** Caution (dépôt de garantie) maximale, en nombre de mois. */
  MAX_CAUTION_MOIS: 2,
} as const;

/** Fourchette de tolérance de l'assistant budget pour les correspondances approchantes. */
export const BUDGET_TOLERANCE = 0.1;

/** Règle du tiers : part maximale recommandée du revenu consacrée au loyer. */
export const AFFORDABILITY_RATIO = 1 / 3;

/**
 * En deçà de ce ratio (budget soutenable seul / loyer médian de la zone visée),
 * l'assistant budget suggère la colocation plutôt qu'une location en solo.
 */
export const COLOCATION_SUGGESTION_RATIO = 0.8;

/** Nombre maximal d'exemples d'annonces renvoyés par l'assistant budget. */
export const BUDGET_ASSISTANT_MAX_RESULTS = 24;

/** Fenêtre (jours) pendant laquelle une annonce nouvellement publiée déclenche une alerte. */
export const SAVED_SEARCH_ALERT_WINDOW_DAYS = 7;

/** Taille minimale d'échantillon avant d'exposer un agrégat du baromètre. */
export const BAROMETER_MIN_SAMPLE_DEFAULT = 5;

/** Bornes de saisie d'un loyer mensuel (FCFA) — garde-fou anti-erreur de saisie. */
export const RENT_MIN = 15_000;
export const RENT_MAX = 5_000_000;

/** Bornes de saisie d'un prix de vente (FCFA) — garde-fou anti-erreur de saisie. */
export const SALE_PRICE_MIN = 1_000_000;
export const SALE_PRICE_MAX = 10_000_000_000;

/** Bornes de surface habitable (m²). */
export const SURFACE_MIN = 6;
export const SURFACE_MAX = 2_000;

/** Bornes de surface d'un terrain / d'une parcelle (m²). */
export const TERRAIN_SURFACE_MIN = 50;
export const TERRAIN_SURFACE_MAX = 500_000;

/** Bornes de surface d'un local commercial / magasin / entrepôt (m²). */
export const COMMERCE_SURFACE_MIN = 4;
export const COMMERCE_SURFACE_MAX = 20_000;

/** Nombre de photos exigées / autorisées par annonce. */
export const LISTING_PHOTO_MIN = 3;
export const LISTING_PHOTO_MAX = 12;

/** Vidéo de visite : facultative, une seule par annonce, durée plafonnée. */
export const LISTING_VIDEO_MAX_DURATION_SECONDS = 180;

/**
 * Prix d'achat convenu (location-vente) — mêmes bornes que la vente classique :
 * c'est le même type de montant, réglé pour l'essentiel hors plateforme.
 */
export const LOCATION_VENTE_PRIX_MIN = SALE_PRICE_MIN;
export const LOCATION_VENTE_PRIX_MAX = SALE_PRICE_MAX;

/**
 * Durée de l'option d'achat, en mois. Bornée pour rester un rent-to-own
 * raisonnable (ni un simple bail déguisé, ni un engagement sur plusieurs
 * décennies).
 */
export const LOCATION_VENTE_DUREE_OPTION_MOIS_MIN = 6;
export const LOCATION_VENTE_DUREE_OPTION_MOIS_MAX = 120;

/**
 * Part maximale d'une mensualité créditable vers le prix d'achat. Plafonnée à
 * 70 % pour garantir, avec le taux de commission courant, un reste net positif
 * au bailleur à chaque échéance (voir `calculerEcheanceLocationVente`) — la
 * validation stricte a lieu côté service, avec le taux de commission réel.
 */
export const LOCATION_VENTE_PART_ACHAT_MAX_PCT = 70;

/**
 * Rayon (mètres) en deçà duquel deux annonces de même type, dans un quartier
 * non desservi par la CIE/SODECI (donc sans numéro de compteur pour dédoublonner),
 * sont considérées comme le même bien et refusées à la publication.
 */
export const LISTING_GEO_DEDUP_METERS = 60;

/**
 * Nombre de signalements communautaires ouverts qui met automatiquement une
 * annonce en suspension le temps d'un examen humain.
 */
export const LISTING_REPORT_SUSPEND_THRESHOLD = 3;
