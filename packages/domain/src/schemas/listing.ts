import { z } from 'zod';
import {
  LISTING_PHOTO_MAX,
  LISTING_PHOTO_MIN,
  LOCATION_VENTE_DUREE_OPTION_MOIS_MAX,
  LOCATION_VENTE_DUREE_OPTION_MOIS_MIN,
  LOCATION_VENTE_PART_ACHAT_MAX_PCT,
  LOCATION_VENTE_PRIX_MAX,
  LOCATION_VENTE_PRIX_MIN,
  RENT_MAX,
  RENT_MIN,
  SALE_PRICE_MAX,
  SALE_PRICE_MIN,
  TERRAIN_SURFACE_MAX,
} from '../constants.js';
import {
  courteDureeApplicable,
  locationVenteApplicable,
  meubleApplicable,
  plafondsLegauxApplicables,
  regleDeType,
} from '../catalogue.js';
import {
  Commune,
  ListingReportMotif,
  ListingStatus,
  PropertyCategory,
  PropertyType,
  RattachementType,
  TransactionType,
  VerificationLevel,
} from '../enums.js';
import { verifierAvanceCaution } from '../legal.js';
import { geoPoint } from './common.js';
import { courteDureeTermsSchema, courteDureeTermsViewSchema } from './reservation.js';

/**
 * Normalise un identifiant technique (n° de compteur, référence foncière) :
 * majuscules, sans espaces ni séparateurs — pour que la comparaison d'unicité
 * soit fiable quelle que soit la façon dont le bailleur l'a saisi.
 */
export const identifiantBien = z
  .string()
  .trim()
  .min(3, 'Au moins 3 caractères')
  .max(40)
  .transform((v) => v.toUpperCase().replace(/[\s.\-/]/g, ''));

const listingCore = z.object({
  titre: z.string().trim().min(8, 'Titre trop court').max(120),
  description: z.string().trim().min(20, 'Décrivez le bien en quelques phrases').max(4000),
  /** Location ou vente. Une annonce ne porte que sur une transaction. */
  transactionType: z.nativeEnum(TransactionType),
  type: z.nativeEnum(PropertyType),
  commune: z.nativeEnum(Commune),
  quartier: z.string().trim().min(2).max(80),
  /** Adresse déclarée : lot, rue, repères — indispensable, surtout en zone non desservie. */
  adresseDeclaree: z.string().trim().min(5, 'Adresse trop imprécise').max(200),
  reperes: z.string().trim().max(240).optional(),
  geo: geoPoint,
  /** Surface : habitable pour un logement, au sol pour un terrain ou un local. */
  surfaceM2: z.number().int().min(1).max(TERRAIN_SURFACE_MAX),
  /** Nombre de pièces — requis pour un logement, sans objet pour un terrain. */
  nombrePieces: z.number().int().min(1).max(50).optional(),
  meuble: z.boolean().default(false),
  // ── Location ────────────────────────────────────────────────────────────────
  loyerMensuel: z.number().int().min(RENT_MIN).max(RENT_MAX).optional(),
  avanceDemandee: z.number().int().nonnegative().optional(),
  cautionDemandee: z.number().int().nonnegative().optional(),
  // ── Vente ───────────────────────────────────────────────────────────────────
  prixVente: z.number().int().min(SALE_PRICE_MIN).max(SALE_PRICE_MAX).optional(),
  /** Bien détenu en indivision successorale ? Déclaration obligatoire (source de litiges). */
  indivision: z.boolean().default(false),

  // ── Location-vente (bail avec option d'achat) ──────────────────────────────
  /** Prix d'achat convenu si l'option est levée — réservé à `LOCATION_VENTE`. */
  prixConvenu: z.number().int().min(LOCATION_VENTE_PRIX_MIN).max(LOCATION_VENTE_PRIX_MAX).optional(),
  /** Part (%) de chaque mensualité créditée vers `prixConvenu`. */
  partAchatPourcentage: z.number().int().min(1).max(LOCATION_VENTE_PART_ACHAT_MAX_PCT).optional(),
  /** Durée (mois) pendant laquelle l'option d'achat peut être levée. */
  dureeOptionMois: z
    .number()
    .int()
    .min(LOCATION_VENTE_DUREE_OPTION_MOIS_MIN)
    .max(LOCATION_VENTE_DUREE_OPTION_MOIS_MAX)
    .optional(),

  // ── Location meublée courte durée ───────────────────────────────────────────
  /** Conditions du séjour — obligatoire et réservé à `transactionType = COURTE_DUREE`. */
  courteDuree: courteDureeTermsSchema.optional(),

  // ── Rattachement du bien à une adresse réelle (anti double-location) ──────────
  /** Numéro de compteur CIE (électricité). */
  compteurCie: identifiantBien.optional(),
  /** Numéro de compteur SODECI (eau). */
  compteurSodeci: identifiantBien.optional(),
  /** Référence foncière : n° de lot/îlot, ACD, lettre d'attribution, titre foncier. */
  referenceFonciere: identifiantBien.optional(),
  /**
   * Le quartier n'est pas encore desservi par la CIE/SODECI : le bien n'a aucun
   * compteur. L'annonce est acceptée sur la base de l'adresse + la géolocalisation,
   * mais reste au niveau de vérification le plus bas tant qu'une visite ne l'a pas
   * confirmée.
   */
  zoneNonDesservie: z.boolean().default(false),

  /** Clés de stockage des photos (obtenues via /uploads/sign, purpose LISTING_PHOTO). */
  photos: z
    .array(z.string().min(1))
    .min(LISTING_PHOTO_MIN, `Au moins ${LISTING_PHOTO_MIN} photos`)
    .max(LISTING_PHOTO_MAX, `${LISTING_PHOTO_MAX} photos maximum`),
  /**
   * Clé de stockage d'une vidéo de visite facultative, unique
   * (obtenue via /uploads/sign, purpose LISTING_VIDEO).
   */
  video: z.string().min(1).optional(),
});

export const createListingSchema = listingCore.superRefine((v, ctx) => {
  const regle = regleDeType(v.type);

  // ── Surface cohérente avec la famille de bien ──────────────────────────────
  if (v.surfaceM2 < regle.surfaceMin || v.surfaceM2 > regle.surfaceMax) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['surfaceM2'],
      message: `Surface attendue entre ${regle.surfaceMin} et ${regle.surfaceMax} m² pour ce type de bien.`,
    });
  }

  // ── Nombre de pièces ──────────────────────────────────────────────────────
  if (regle.piecesRequises && (v.nombrePieces === undefined || v.nombrePieces === null)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['nombrePieces'],
      message: 'Indiquez le nombre de pièces.',
    });
  }

  // ── Meublé : location d'un logement uniquement ─────────────────────────────
  if (v.meuble && !meubleApplicable(v.transactionType, v.type)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['meuble'],
      message: 'Le meublé ne s’applique qu’à la location d’un logement.',
    });
  }

  // ── Conditions courte durée : présentes si et seulement si COURTE_DUREE ────
  if (v.transactionType === TransactionType.COURTE_DUREE) {
    if (!v.courteDuree) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['courteDuree'],
        message: 'Renseignez les conditions du séjour (tarif, règlement, horaires).',
      });
    }
    if (!courteDureeApplicable(v.type)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['type'],
        message: 'La location courte durée ne concerne qu’un logement (habitation).',
      });
    }
    for (const champ of [
      'loyerMensuel',
      'avanceDemandee',
      'cautionDemandee',
      'prixVente',
      'prixConvenu',
      'partAchatPourcentage',
      'dureeOptionMois',
    ] as const) {
      if (v[champ] !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [champ],
          message:
            'Une annonce courte durée n’a ni loyer mensuel, ni avance, ni caution, ni prix de vente — seulement un tarif à la journée.',
        });
      }
    }
  } else if (v.courteDuree) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['courteDuree'],
      message: 'Les conditions de séjour sont réservées aux annonces meublées courte durée.',
    });
  }

  if (v.transactionType === TransactionType.LOCATION) {
    // ── Champs financiers de location ───────────────────────────────────────
    if (v.loyerMensuel === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['loyerMensuel'],
        message: 'Indiquez le loyer mensuel.',
      });
    }
    if (v.avanceDemandee === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['avanceDemandee'],
        message: 'Indiquez l’avance demandée (0 si aucune).',
      });
    }
    if (v.cautionDemandee === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cautionDemandee'],
        message: 'Indiquez la caution demandée (0 si aucune).',
      });
    }
    for (const champ of [
      'prixVente',
      'prixConvenu',
      'partAchatPourcentage',
      'dureeOptionMois',
    ] as const) {
      if (v[champ] !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [champ],
          message: 'Une annonce de location classique ne comporte ni prix de vente, ni option d’achat.',
        });
      }
    }
    // ── Plafonds loi n°2019-576 : bail d'habitation seulement ───────────────
    if (
      plafondsLegauxApplicables(v.transactionType, v.type) &&
      v.loyerMensuel !== undefined &&
      v.avanceDemandee !== undefined &&
      v.cautionDemandee !== undefined
    ) {
      const legal = verifierAvanceCaution({
        loyerMensuel: v.loyerMensuel,
        avance: v.avanceDemandee,
        caution: v.cautionDemandee,
      });
      if (!legal.conforme) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['avanceDemandee'],
          message: legal.violations.join(' '),
        });
      }
    }
  } else if (v.transactionType === TransactionType.VENTE) {
    // ── Vente ──────────────────────────────────────────────────────────────
    if (v.prixVente === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['prixVente'],
        message: 'Indiquez le prix de vente.',
      });
    }
    for (const champ of [
      'loyerMensuel',
      'avanceDemandee',
      'cautionDemandee',
      'prixConvenu',
      'partAchatPourcentage',
      'dureeOptionMois',
    ] as const) {
      if (v[champ] !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [champ],
          message: 'Une annonce de vente ne comporte pas de loyer, d’avance, de caution ni d’option d’achat.',
        });
      }
    }
    // Vendre un bien exige une preuve foncière (ACD, lettre d'attribution, titre).
    if (!v.referenceFonciere) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['referenceFonciere'],
        message:
          'Une référence foncière (ACD, lettre d’attribution, titre foncier) est obligatoire pour une vente.',
      });
    }
  } else if (v.transactionType === TransactionType.LOCATION_VENTE) {
    // ── Location-vente (bail avec option d'achat) ───────────────────────────
    if (!locationVenteApplicable(v.type)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['type'],
        message: 'La location-vente ne concerne qu’un logement (habitation).',
      });
    }
    for (const [champ, message] of [
      ['loyerMensuel', 'Indiquez la mensualité.'],
      ['avanceDemandee', 'Indiquez l’avance demandée (0 si aucune).'],
      ['cautionDemandee', 'Indiquez la caution demandée (0 si aucune).'],
      ['prixConvenu', 'Indiquez le prix d’achat convenu.'],
      ['partAchatPourcentage', 'Indiquez la part de chaque mensualité créditée vers le prix d’achat.'],
      ['dureeOptionMois', 'Indiquez la durée de l’option d’achat, en mois.'],
    ] as const) {
      if (v[champ] === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [champ], message });
      }
    }
    if (v.prixVente !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['prixVente'],
        message: 'La location-vente utilise le prix d’achat convenu, pas le prix de vente.',
      });
    }
    // ── Plafonds loi n°2019-576 : mêmes colonnes avance/caution qu’un bail ──
    if (
      plafondsLegauxApplicables(v.transactionType, v.type) &&
      v.loyerMensuel !== undefined &&
      v.avanceDemandee !== undefined &&
      v.cautionDemandee !== undefined
    ) {
      const legal = verifierAvanceCaution({
        loyerMensuel: v.loyerMensuel,
        avance: v.avanceDemandee,
        caution: v.cautionDemandee,
      });
      if (!legal.conforme) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['avanceDemandee'],
          message: legal.violations.join(' '),
        });
      }
    }
    // Comme la vente dont elle partage l'issue, la location-vente exige une preuve foncière.
    if (!v.referenceFonciere) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['referenceFonciere'],
        message:
          'Une référence foncière (ACD, lettre d’attribution, titre foncier) est obligatoire pour une location-vente.',
      });
    }
  }

  // ── Rattachement du bien à une adresse réelle (anti double-annonce) ────────
  if (
    !v.zoneNonDesservie &&
    !(v.compteurCie ?? v.compteurSodeci ?? v.referenceFonciere)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['compteurCie'],
      message:
        'Indiquez au moins un rattachement (compteur CIE, compteur SODECI ou référence foncière), ou cochez « quartier non desservi ».',
    });
  }
});
export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = z
  .object({
    titre: z.string().trim().min(8).max(120).optional(),
    description: z.string().trim().min(20).max(4000).optional(),
    reperes: z.string().trim().max(240).nullable().optional(),
    adresseDeclaree: z.string().trim().min(5).max(200).optional(),
    meuble: z.boolean().optional(),
    loyerMensuel: z.number().int().min(RENT_MIN).max(RENT_MAX).optional(),
    avanceDemandee: z.number().int().nonnegative().optional(),
    cautionDemandee: z.number().int().nonnegative().optional(),
    prixVente: z.number().int().min(SALE_PRICE_MIN).max(SALE_PRICE_MAX).optional(),
    prixConvenu: z.number().int().min(LOCATION_VENTE_PRIX_MIN).max(LOCATION_VENTE_PRIX_MAX).optional(),
    partAchatPourcentage: z.number().int().min(1).max(LOCATION_VENTE_PART_ACHAT_MAX_PCT).optional(),
    dureeOptionMois: z
      .number()
      .int()
      .min(LOCATION_VENTE_DUREE_OPTION_MOIS_MIN)
      .max(LOCATION_VENTE_DUREE_OPTION_MOIS_MAX)
      .optional(),
    /** Conditions du séjour — accepté seulement sur une annonce `COURTE_DUREE`. */
    courteDuree: courteDureeTermsSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'Aucune modification fournie',
  });
export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const listingModerationSchema = z
  .object({
    decision: z.enum(['PUBLIER', 'REJETER', 'SUSPENDRE']),
    motif: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.decision === 'PUBLIER' || Boolean(v.motif && v.motif.length >= 5), {
    message: 'Un motif est obligatoire pour un rejet ou une suspension',
    path: ['motif'],
  });
export type ListingModerationInput = z.infer<typeof listingModerationSchema>;

export const listingReportSchema = z.object({
  motif: z.nativeEnum(ListingReportMotif),
  details: z.string().trim().min(10, 'Précisez votre signalement').max(1000),
});
export type ListingReportInput = z.infer<typeof listingReportSchema>;

// ── Vues renvoyées par l'API ──────────────────────────────────────────────────

export const listingPhotoSchema = z.object({
  id: z.string().uuid(),
  /** URL publique de la version filigranée. `null` tant que le worker n'a pas fini. */
  url: z.string().url().nullable(),
  pretPourAffichage: z.boolean(),
});
export type ListingPhoto = z.infer<typeof listingPhotoSchema>;

/** Vidéo de visite filigranée (voir `LISTING_VIDEO_MAX_DURATION_SECONDS`). */
export const listingVideoSchema = z.object({
  id: z.string().uuid(),
  /** URL publique de la version filigranée. `null` tant que le worker n'a pas fini. */
  url: z.string().url().nullable(),
  /** Vignette (image fixe) filigranée, pour l'attribut `poster` du lecteur. */
  posterUrl: z.string().url().nullable(),
  durationSeconds: z.number().int().nullable(),
  pretPourAffichage: z.boolean(),
});
export type ListingVideo = z.infer<typeof listingVideoSchema>;

const proprietaireResume = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  monbailScore: z.number().nullable(),
  badges: z.array(z.string()),
});

/** Carte d'annonce dans une liste / des résultats de recherche. */
export const listingSummarySchema = z.object({
  id: z.string().uuid(),
  titre: z.string(),
  transactionType: z.nativeEnum(TransactionType),
  type: z.nativeEnum(PropertyType),
  categorie: z.nativeEnum(PropertyCategory),
  commune: z.nativeEnum(Commune),
  quartier: z.string(),
  surfaceM2: z.number(),
  /** `null` pour un terrain ou un local sans découpage en pièces. */
  nombrePieces: z.number().nullable(),
  meuble: z.boolean(),
  /** Loyer mensuel (FCFA) — `null` pour une annonce de vente. */
  loyerMensuel: z.number().nullable(),
  /** Loyer au m² (FCFA) — `null` pour une annonce de vente. */
  loyerM2: z.number().nullable(),
  /** Prix de vente (FCFA) — `null` pour une annonce de location. */
  prixVente: z.number().nullable(),
  /** Prix de vente au m² (FCFA) — `null` pour une annonce de location. */
  prixVenteM2: z.number().nullable(),
  /** Tarif à la journée (FCFA) — non nul uniquement pour une annonce `COURTE_DUREE`. */
  tarifJournee: z.number().nullable(),
  /** Prix d'achat convenu (FCFA) — non nul uniquement pour une annonce `LOCATION_VENTE`. */
  prixConvenu: z.number().nullable(),
  status: z.nativeEnum(ListingStatus),
  verificationLevel: z.nativeEnum(VerificationLevel),
  zoneNonDesservie: z.boolean(),
  photoUrl: z.string().url().nullable(),
  publieLe: z.string().nullable(),
  /** Mise en avant payante active (M9) — remonte en tête de recherche. */
  enAvant: z.boolean(),
  /** Une vidéo de visite filigranée est disponible (badge carte). */
  aVideo: z.boolean(),
});
export type ListingSummary = z.infer<typeof listingSummarySchema>;

/** Détail public d'une annonce. */
export const listingSchema = listingSummarySchema.extend({
  description: z.string(),
  adresseDeclaree: z.string(),
  reperes: z.string().nullable(),
  geo: geoPoint.nullable(),
  avanceDemandee: z.number().nullable(),
  cautionDemandee: z.number().nullable(),
  avanceMois: z.number().nullable(),
  cautionMois: z.number().nullable(),
  indivision: z.boolean(),
  /** Part (%) de chaque mensualité créditée vers `prixConvenu` — `LOCATION_VENTE` uniquement. */
  partAchatPourcentage: z.number().nullable(),
  /** Durée (mois) de l'option d'achat — `LOCATION_VENTE` uniquement. */
  dureeOptionMois: z.number().nullable(),
  /** Conditions du séjour — non nul uniquement pour une annonce `COURTE_DUREE`. */
  courteDuree: courteDureeTermsViewSchema.nullable(),
  /** Quels rattachements sont au dossier (valeurs masquées côté public). */
  rattachements: z.array(z.nativeEnum(RattachementType)),
  photos: z.array(listingPhotoSchema),
  /** `null` si le bailleur n'a pas déposé de vidéo de visite. */
  video: listingVideoSchema.nullable(),
  proprietaire: proprietaireResume,
});
export type Listing = z.infer<typeof listingSchema>;

/** Vue d'une annonce pour son propriétaire : valeurs de rattachement lisibles + état. */
export const myListingSchema = listingSchema.extend({
  compteurCie: z.string().nullable(),
  compteurSodeci: z.string().nullable(),
  referenceFonciere: z.string().nullable(),
  motifModeration: z.string().nullable(),
  modifiable: z.boolean(),
  /**
   * Prix suggéré par le baromètre au moment du dépôt (FCFA) — `null` si aucune
   * estimation n'était disponible. `prixSuggereEcart` = écart en % du montant
   * demandé par rapport à cette estimation.
   */
  prixSuggere: z.number().int().nullable(),
  prixSuggereEcart: z.number().nullable(),
});
export type MyListing = z.infer<typeof myListingSchema>;

/** Vue de modération (admin) : tout le détail + KYC du propriétaire + photos originales. */
export const listingModerationViewSchema = myListingSchema.extend({
  proprietaireKyc: z.string(),
  proprietairePhone: z.string(),
  photosOriginales: z.array(z.object({ id: z.string().uuid(), viewUrl: z.string().url() })),
  /** Vidéo d'origine (avant filigranage), pour la revue anti-fraude. `null` si aucune vidéo. */
  videoOriginale: z.object({ viewUrl: z.string().url() }).nullable(),
});
export type ListingModerationView = z.infer<typeof listingModerationViewSchema>;

export const listingModerationRowSchema = z.object({
  id: z.string().uuid(),
  titre: z.string(),
  transactionType: z.nativeEnum(TransactionType),
  type: z.nativeEnum(PropertyType),
  commune: z.nativeEnum(Commune),
  quartier: z.string(),
  /** Loyer mensuel (FCFA) pour une location, prix de vente (FCFA) pour une vente. */
  montant: z.number(),
  proprietaireNom: z.string(),
  proprietaireKyc: z.string(),
  zoneNonDesservie: z.boolean(),
  nbPhotos: z.number(),
  soumiseLe: z.string(),
});
export type ListingModerationRow = z.infer<typeof listingModerationRowSchema>;

export const listingPageSchema = z.object({
  items: z.array(listingSummarySchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type ListingPage = z.infer<typeof listingPageSchema>;
