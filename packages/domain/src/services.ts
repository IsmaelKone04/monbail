/**
 * Place de marché de services (M11) — déménagement et ménage.
 *
 * Étape 1 : capture d'intérêt. L'usager décrit son besoin, obtient une **estimation
 * déterministe** (barème fixe, aucun ML), puis dépose une demande que l'équipe
 * monbail qualifie et confie à un prestataire référencé. Le paiement par la
 * plateforme et la marketplace ouverte (mise en concurrence des prestataires)
 * viendront dans un second temps — voir docs/CAHIER-DES-CHARGES.md § 21.
 *
 * Le barème vit ici, en clair et versionné, comme les poids du monbail Score :
 * l'estimation doit être reproductible et explicable à l'usager.
 */

/** Nature de la prestation. */
export const ServiceType = {
  DEMENAGEMENT: 'DEMENAGEMENT',
  MENAGE: 'MENAGE',
} as const;
export type ServiceType = (typeof ServiceType)[keyof typeof ServiceType];

/** Cycle de vie d'une demande de service. */
export const ServiceRequestStatus = {
  NOUVELLE: 'NOUVELLE',
  EN_QUALIFICATION: 'EN_QUALIFICATION',
  DEVIS_ENVOYE: 'DEVIS_ENVOYE',
  PLANIFIEE: 'PLANIFIEE',
  REALISEE: 'REALISEE',
  ANNULEE: 'ANNULEE',
} as const;
export type ServiceRequestStatus =
  (typeof ServiceRequestStatus)[keyof typeof ServiceRequestStatus];

/** Gabarit du logement, dérivé de la surface et du nombre de pièces. */
export const LogementTaille = {
  PETIT: 'PETIT',
  MOYEN: 'MOYEN',
  GRAND: 'GRAND',
  TRES_GRAND: 'TRES_GRAND',
} as const;
export type LogementTaille = (typeof LogementTaille)[keyof typeof LogementTaille];

/** Distance du déménagement — détermine le facteur de transport. */
export const ServiceDistance = {
  MEME_COMMUNE: 'MEME_COMMUNE',
  GRAND_ABIDJAN: 'GRAND_ABIDJAN',
  INTERIEUR_PAYS: 'INTERIEUR_PAYS',
} as const;
export type ServiceDistance = (typeof ServiceDistance)[keyof typeof ServiceDistance];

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

export const LOGEMENT_TAILLE_LABEL: Record<LogementTaille, string> = {
  PETIT: 'Petit (studio / 1 pièce)',
  MOYEN: 'Moyen (2 à 3 pièces)',
  GRAND: 'Grand (4 à 5 pièces)',
  TRES_GRAND: 'Très grand (villa / 6 pièces et plus)',
};

export const SERVICE_DISTANCE_LABEL: Record<ServiceDistance, string> = {
  MEME_COMMUNE: 'Dans la même commune',
  GRAND_ABIDJAN: 'Ailleurs dans le Grand Abidjan',
  INTERIEUR_PAYS: 'Vers l’intérieur du pays',
};

// ── Barème ───────────────────────────────────────────────────────────────────

/** Ménage complet d'entrée / de sortie, par gabarit (FCFA). */
export const SERVICE_MENAGE_BASE: Record<LogementTaille, number> = {
  PETIT: 20_000,
  MOYEN: 35_000,
  GRAND: 55_000,
  TRES_GRAND: 80_000,
};

/** Déménagement (main-d'œuvre + camion) sur une même commune, par gabarit (FCFA). */
export const SERVICE_DEMENAGEMENT_BASE: Record<LogementTaille, number> = {
  PETIT: 45_000,
  MOYEN: 90_000,
  GRAND: 160_000,
  TRES_GRAND: 250_000,
};

/** Facteur appliqué à la base déménagement selon la distance. */
export const SERVICE_DISTANCE_FACTEUR: Record<ServiceDistance, number> = {
  MEME_COMMUNE: 1,
  GRAND_ABIDJAN: 1.25,
  INTERIEUR_PAYS: 1.8,
};

/** Surcoût par niveau à monter / descendre sans ascenseur (départ + arrivée cumulés). */
export const SERVICE_ETAGE_SURCOUT = 8_000;
export const SERVICE_ETAGE_MAX = 8;

/** Fourniture des cartons + emballage / déballage : +20 %. */
export const SERVICE_EMBALLAGE_FACTEUR = 1.2;

/** Nettoyage approfondi après travaux ou longue vacance : +40 %. */
export const SERVICE_MENAGE_APPROFONDI_FACTEUR = 1.4;

/** Nettoyage des vitres et baies (forfait). */
export const SERVICE_VITRES_SURCOUT = 5_000;

/** Amplitude de la fourchette autour du point estimé (± 20 %). */
export const SERVICE_FOURCHETTE_RATIO = 0.2;

/** Plancher d'une estimation (aucune prestation en dessous). */
export const SERVICE_MONTANT_MIN = 10_000;

// ── Estimation ───────────────────────────────────────────────────────────────

export interface EntreeEstimationService {
  type: ServiceType;
  surfaceM2: number;
  nombrePieces: number;
  /** Déménagement : distance entre l'ancien et le nouveau logement. */
  distance?: ServiceDistance;
  /** Déménagement : niveaux sans ascenseur, cumulés départ + arrivée (0 à 8). */
  etagesSansAscenseur?: number;
  /** Déménagement : fourniture des cartons et emballage. */
  emballage?: boolean;
  /** Ménage : nettoyage approfondi (post-travaux, longue vacance). */
  menageApprofondi?: boolean;
  /** Ménage : nettoyage des vitres et baies vitrées. */
  vitres?: boolean;
}

export interface EstimationService {
  type: ServiceType;
  taille: LogementTaille;
  /** Montant conseillé, arrondi (FCFA). */
  montantEstime: number;
  fourchetteBasse: number;
  fourchetteHaute: number;
  /** Éléments retenus pour le calcul, à afficher à l'usager. */
  hypotheses: string[];
}

/**
 * Gabarit du logement : on retient le plus contraignant des deux critères
 * (surface, nombre de pièces). Déterministe.
 */
export function tailleLogement(surfaceM2: number, nombrePieces: number): LogementTaille {
  const surface = Number.isFinite(surfaceM2) ? surfaceM2 : 0;
  const pieces = Number.isFinite(nombrePieces) ? nombrePieces : 0;
  const parSurface: LogementTaille =
    surface > 160 ? 'TRES_GRAND' : surface > 90 ? 'GRAND' : surface > 45 ? 'MOYEN' : 'PETIT';
  const parPieces: LogementTaille =
    pieces >= 6 ? 'TRES_GRAND' : pieces >= 4 ? 'GRAND' : pieces >= 2 ? 'MOYEN' : 'PETIT';
  const rang: Record<LogementTaille, number> = { PETIT: 0, MOYEN: 1, GRAND: 2, TRES_GRAND: 3 };
  return rang[parSurface] >= rang[parPieces] ? parSurface : parPieces;
}

/** Arrondit une estimation au multiple de 5 000 FCFA le plus proche, plancher inclus. */
export function arrondiService(montant: number): number {
  if (!Number.isFinite(montant) || montant <= 0) return SERVICE_MONTANT_MIN;
  return Math.max(SERVICE_MONTANT_MIN, Math.round(montant / 5_000) * 5_000);
}

/** Ramène un nombre d'étages dans les bornes acceptées. */
export function normaliserEtages(etages: number | undefined): number {
  if (!Number.isFinite(etages) || !etages || etages <= 0) return 0;
  return Math.min(SERVICE_ETAGE_MAX, Math.floor(etages));
}

/**
 * Estimation déterministe du coût d'une prestation à partir du barème ci-dessus.
 * Ne dépend d'aucune donnée externe : mêmes entrées → même sortie.
 */
export function estimerService(entree: EntreeEstimationService): EstimationService {
  const taille = tailleLogement(entree.surfaceM2, entree.nombrePieces);
  const hypotheses: string[] = [];
  let montant: number;

  if (entree.type === 'MENAGE') {
    montant = SERVICE_MENAGE_BASE[taille];
    hypotheses.push(
      `Ménage complet d'un logement de gabarit « ${LOGEMENT_TAILLE_LABEL[taille].toLowerCase()} »`,
    );
    if (entree.menageApprofondi) {
      montant *= SERVICE_MENAGE_APPROFONDI_FACTEUR;
      hypotheses.push('Nettoyage approfondi (après travaux ou longue vacance)');
    }
    if (entree.vitres) {
      montant += SERVICE_VITRES_SURCOUT;
      hypotheses.push('Nettoyage des vitres et baies vitrées');
    }
  } else {
    montant = SERVICE_DEMENAGEMENT_BASE[taille];
    const distance = entree.distance ?? 'MEME_COMMUNE';
    montant *= SERVICE_DISTANCE_FACTEUR[distance];
    hypotheses.push(
      `Déménagement d'un logement de gabarit « ${LOGEMENT_TAILLE_LABEL[
        taille
      ].toLowerCase()} » — ${SERVICE_DISTANCE_LABEL[distance].toLowerCase()}`,
    );
    const etages = normaliserEtages(entree.etagesSansAscenseur);
    if (etages > 0) {
      montant += etages * SERVICE_ETAGE_SURCOUT;
      hypotheses.push(`${etages} niveau(x) sans ascenseur (départ + arrivée)`);
    }
    if (entree.emballage) {
      montant *= SERVICE_EMBALLAGE_FACTEUR;
      hypotheses.push('Fourniture des cartons, emballage et déballage');
    }
  }

  const montantEstime = arrondiService(montant);
  return {
    type: entree.type,
    taille,
    montantEstime,
    fourchetteBasse: arrondiService(montantEstime * (1 - SERVICE_FOURCHETTE_RATIO)),
    fourchetteHaute: arrondiService(montantEstime * (1 + SERVICE_FOURCHETTE_RATIO)),
    hypotheses,
  };
}
