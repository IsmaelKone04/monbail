import { z } from 'zod';
import { RENT_MAX, RENT_MIN, SURFACE_MAX, SURFACE_MIN } from '../constants.js';
import { Commune, ListingStatus, PropertyType, VerificationLevel } from '../enums.js';
import { geoPoint } from './common.js';

export const createListingSchema = z
  .object({
    titre: z.string().trim().min(8).max(120),
    description: z.string().trim().min(20).max(4000),
    type: z.nativeEnum(PropertyType),
    commune: z.nativeEnum(Commune),
    quartier: z.string().trim().min(2).max(80),
    reperes: z.string().trim().max(240).optional(),
    geo: geoPoint,
    surfaceM2: z.number().int().min(SURFACE_MIN).max(SURFACE_MAX),
    nombrePieces: z.number().int().min(1).max(20),
    meuble: z.boolean().default(false),
    loyerMensuel: z.number().int().min(RENT_MIN).max(RENT_MAX),
    avanceDemandee: z.number().int().nonnegative(),
    cautionDemandee: z.number().int().nonnegative(),
    /** Numéro du compteur CIE ou SODECI — clé d'unicité du bien (anti double location). */
    numeroCompteur: z.string().trim().min(3).max(40),
    /** Clés de stockage des photos (obtenues via /uploads/sign). */
    photos: z.array(z.string().min(1)).min(3, 'Au moins 3 photos').max(20),
    /** Bien détenu en indivision successorale ? Déclaration obligatoire. */
    indivision: z.boolean(),
  })
  .refine((v) => v.avanceDemandee <= v.loyerMensuel * 2 + v.loyerMensuel * 0.005, {
    message: "L'avance dépasse le plafond légal de 2 mois",
    path: ['avanceDemandee'],
  })
  .refine((v) => v.cautionDemandee <= v.loyerMensuel * 2 + v.loyerMensuel * 0.005, {
    message: 'La caution dépasse le plafond légal de 2 mois',
    path: ['cautionDemandee'],
  });
export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = z.object({
  titre: z.string().trim().min(8).max(120).optional(),
  description: z.string().trim().min(20).max(4000).optional(),
  loyerMensuel: z.number().int().min(RENT_MIN).max(RENT_MAX).optional(),
  avanceDemandee: z.number().int().nonnegative().optional(),
  cautionDemandee: z.number().int().nonnegative().optional(),
  reperes: z.string().trim().max(240).optional(),
});
export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const listingModerationSchema = z.object({
  listingId: z.string().uuid(),
  decision: z.enum(['PUBLIER', 'REJETER', 'SUSPENDRE']),
  motif: z.string().max(500).optional(),
});
export type ListingModerationInput = z.infer<typeof listingModerationSchema>;

export const listingPhotoSchema = z.object({
  id: z.string().uuid(),
  url: z.string().url(),
  urlFiligrane: z.string().url(),
});

export const listingSchema = z.object({
  id: z.string().uuid(),
  titre: z.string(),
  description: z.string(),
  type: z.nativeEnum(PropertyType),
  commune: z.nativeEnum(Commune),
  quartier: z.string(),
  reperes: z.string().nullable(),
  surfaceM2: z.number(),
  nombrePieces: z.number(),
  meuble: z.boolean(),
  loyerMensuel: z.number(),
  avanceDemandee: z.number(),
  cautionDemandee: z.number(),
  loyerM2: z.number(),
  status: z.nativeEnum(ListingStatus),
  verificationLevel: z.nativeEnum(VerificationLevel),
  photos: z.array(listingPhotoSchema),
  proprietaire: z.object({
    id: z.string().uuid(),
    fullName: z.string(),
    monbailScore: z.number().nullable(),
    badges: z.array(z.string()),
  }),
  publieLe: z.string().nullable(),
});
export type Listing = z.infer<typeof listingSchema>;

/** Signalement communautaire d'une annonce (bien en litige, photos volées…). */
export const listingReportSchema = z.object({
  listingId: z.string().uuid(),
  motif: z.enum([
    'BIEN_EN_LITIGE',
    'PHOTOS_VOLEES',
    'DEJA_LOUE',
    'FAUX_PROPRIETAIRE',
    'PRIX_ABUSIF',
    'AUTRE',
  ]),
  details: z.string().trim().min(10).max(1000),
});
export type ListingReportInput = z.infer<typeof listingReportSchema>;
