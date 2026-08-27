import { z } from 'zod';
import { Commune, PropertyType } from '../enums.js';

export const searchListingsSchema = z.object({
  /** Budget cible mensuel (FCFA). La recherche renvoie exact + approchant (± 10 %). */
  budget: z.coerce.number().int().positive().optional(),
  commune: z.nativeEnum(Commune).optional(),
  quartier: z.string().trim().min(2).max(80).optional(),
  type: z.nativeEnum(PropertyType).optional(),
  nombrePiecesMin: z.coerce.number().int().min(1).max(20).optional(),
  meuble: z.coerce.boolean().optional(),
  surfaceMin: z.coerce.number().int().positive().optional(),
  tri: z.enum(['RECENT', 'PRIX_ASC', 'PRIX_DESC']).default('RECENT'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type SearchListingsInput = z.infer<typeof searchListingsSchema>;

export const affordabilitySchema = z.object({
  revenuMensuel: z.coerce.number().int().positive(),
  commune: z.nativeEnum(Commune).optional(),
});
export type AffordabilityInput = z.infer<typeof affordabilitySchema>;

export const savedSearchSchema = z.object({
  label: z.string().trim().min(1).max(60),
  criteres: searchListingsSchema.partial(),
  alertesActives: z.boolean().default(true),
});
export type SavedSearchInput = z.infer<typeof savedSearchSchema>;
