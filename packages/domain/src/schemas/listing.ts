import { z } from 'zod';
import {
  LEGAL,
  LISTING_PHOTO_MAX,
  LISTING_PHOTO_MIN,
  RENT_MAX,
  RENT_MIN,
  SURFACE_MAX,
  SURFACE_MIN,
} from '../constants.js';
import {
  Commune,
  ListingReportMotif,
  ListingStatus,
  PropertyType,
  RattachementType,
  VerificationLevel,
} from '../enums.js';
import { geoPoint } from './common.js';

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
  type: z.nativeEnum(PropertyType),
  commune: z.nativeEnum(Commune),
  quartier: z.string().trim().min(2).max(80),
  /** Adresse déclarée : lot, rue, repères — indispensable, surtout en zone non desservie. */
  adresseDeclaree: z.string().trim().min(5, 'Adresse trop imprécise').max(200),
  reperes: z.string().trim().max(240).optional(),
  geo: geoPoint,
  surfaceM2: z.number().int().min(SURFACE_MIN).max(SURFACE_MAX),
  nombrePieces: z.number().int().min(1).max(20),
  meuble: z.boolean().default(false),
  loyerMensuel: z.number().int().min(RENT_MIN).max(RENT_MAX),
  avanceDemandee: z.number().int().nonnegative(),
  cautionDemandee: z.number().int().nonnegative(),
  /** Bien détenu en indivision successorale ? Déclaration obligatoire (source de litiges). */
  indivision: z.boolean().default(false),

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
});

export const createListingSchema = listingCore
  .refine(
    (v) => v.avanceDemandee <= v.loyerMensuel * LEGAL.MAX_AVANCE_MOIS + v.loyerMensuel * 0.005,
    {
      message: `L'avance ne peut pas dépasser ${LEGAL.MAX_AVANCE_MOIS} mois de loyer (loi n°2019-576)`,
      path: ['avanceDemandee'],
    },
  )
  .refine(
    (v) => v.cautionDemandee <= v.loyerMensuel * LEGAL.MAX_CAUTION_MOIS + v.loyerMensuel * 0.005,
    {
      message: `La caution ne peut pas dépasser ${LEGAL.MAX_CAUTION_MOIS} mois de loyer (loi n°2019-576)`,
      path: ['cautionDemandee'],
    },
  )
  .refine(
    (v) =>
      v.zoneNonDesservie || Boolean(v.compteurCie ?? v.compteurSodeci ?? v.referenceFonciere),
    {
      message:
        'Indiquez au moins un rattachement (compteur CIE, compteur SODECI ou référence foncière), ou cochez « quartier non desservi ».',
      path: ['compteurCie'],
    },
  );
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
  type: z.nativeEnum(PropertyType),
  commune: z.nativeEnum(Commune),
  quartier: z.string(),
  surfaceM2: z.number(),
  nombrePieces: z.number(),
  meuble: z.boolean(),
  loyerMensuel: z.number(),
  loyerM2: z.number(),
  status: z.nativeEnum(ListingStatus),
  verificationLevel: z.nativeEnum(VerificationLevel),
  zoneNonDesservie: z.boolean(),
  photoUrl: z.string().url().nullable(),
  publieLe: z.string().nullable(),
});
export type ListingSummary = z.infer<typeof listingSummarySchema>;

/** Détail public d'une annonce. */
export const listingSchema = listingSummarySchema.extend({
  description: z.string(),
  adresseDeclaree: z.string(),
  reperes: z.string().nullable(),
  geo: geoPoint.nullable(),
  avanceDemandee: z.number(),
  cautionDemandee: z.number(),
  avanceMois: z.number(),
  cautionMois: z.number(),
  indivision: z.boolean(),
  /** Quels rattachements sont au dossier (valeurs masquées côté public). */
  rattachements: z.array(z.nativeEnum(RattachementType)),
  photos: z.array(listingPhotoSchema),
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
});
export type MyListing = z.infer<typeof myListingSchema>;

/** Vue de modération (admin) : tout le détail + KYC du propriétaire + photos originales. */
export const listingModerationViewSchema = myListingSchema.extend({
  proprietaireKyc: z.string(),
  proprietairePhone: z.string(),
  photosOriginales: z.array(z.object({ id: z.string().uuid(), viewUrl: z.string().url() })),
});
export type ListingModerationView = z.infer<typeof listingModerationViewSchema>;

export const listingModerationRowSchema = z.object({
  id: z.string().uuid(),
  titre: z.string(),
  commune: z.nativeEnum(Commune),
  quartier: z.string(),
  loyerMensuel: z.number(),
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
