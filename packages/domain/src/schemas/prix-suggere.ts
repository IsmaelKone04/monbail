import { z } from 'zod';
import { TERRAIN_SURFACE_MAX } from '../constants.js';
import { Commune, PropertyType, TransactionType } from '../enums.js';

/** Paramètres de la demande de prix suggéré (dépôt / modification d'annonce). */
export const suggestionPrixQuerySchema = z.object({
  transactionType: z.nativeEnum(TransactionType),
  type: z.nativeEnum(PropertyType),
  commune: z.nativeEnum(Commune),
  quartier: z.string().trim().min(2).max(80).optional(),
  surfaceM2: z.coerce.number().int().min(1).max(TERRAIN_SURFACE_MAX),
});
export type SuggestionPrixQuery = z.infer<typeof suggestionPrixQuerySchema>;

export const suggestionPrixSchema = z.object({
  transactionType: z.nativeEnum(TransactionType),
  surfaceM2: z.number().int(),
  prixM2Median: z.number(),
  montantSuggere: z.number().int(),
  fourchetteBasse: z.number().int(),
  fourchetteHaute: z.number().int(),
  base: z.enum(['QUARTIER_TYPE', 'COMMUNE_TYPE', 'COMMUNE_CATEGORIE', 'COMMUNE']),
  echantillon: z.number().int(),
  confiance: z.enum(['ELEVEE', 'MOYENNE', 'FAIBLE']),
});

/**
 * Réponse de `GET /barometre/prix-suggere`. `disponible: false` quand
 * l'échantillon de marché est insuffisant — ce n'est pas une erreur.
 */
export const suggestionPrixResponseSchema = z.object({
  disponible: z.boolean(),
  motif: z.string().nullable(),
  seuilEchantillon: z.number().int(),
  suggestion: suggestionPrixSchema.nullable(),
});
export type SuggestionPrixResponse = z.infer<typeof suggestionPrixResponseSchema>;
