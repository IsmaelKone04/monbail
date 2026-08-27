import { z } from 'zod';
import { RENT_MAX, RENT_MIN, SALE_PRICE_MAX } from '../constants.js';
import { Commune, PropertyCategory, PropertyType, TransactionType } from '../enums.js';
import { listingSummarySchema } from './listing.js';

/** Critères de recherche d'annonces publiées. */
export const searchListingsSchema = z.object({
  /** Location ou vente. Absent = les deux. */
  transactionType: z.nativeEnum(TransactionType).optional(),
  /** Famille de bien (habitation, terrain, commerce). */
  categorie: z.nativeEnum(PropertyCategory).optional(),
  /** Budget cible mensuel de location (FCFA). Renvoie exact + approchant (± 10 %). */
  budget: z.coerce.number().int().positive().optional(),
  /** Prix de vente maximum (FCFA) — pour une recherche de bien à acheter. */
  prixMax: z.coerce.number().int().positive().max(SALE_PRICE_MAX).optional(),
  /** Prix de vente minimum (FCFA). */
  prixMin: z.coerce.number().int().positive().max(SALE_PRICE_MAX).optional(),
  commune: z.nativeEnum(Commune).optional(),
  quartier: z.string().trim().min(2).max(80).optional(),
  type: z.nativeEnum(PropertyType).optional(),
  nombrePiecesMin: z.coerce.number().int().min(1).max(50).optional(),
  meuble: z.coerce.boolean().optional(),
  surfaceMin: z.coerce.number().int().positive().optional(),
  tri: z.enum(['RECENT', 'PRIX_ASC', 'PRIX_DESC']).default('RECENT'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type SearchListingsInput = z.infer<typeof searchListingsSchema>;

/** Filtres réutilisables (sans pagination ni tri) — pour l'assistant et les recherches sauvegardées. */
export const searchCriteriaSchema = searchListingsSchema
  .pick({
    transactionType: true,
    categorie: true,
    budget: true,
    prixMax: true,
    prixMin: true,
    commune: true,
    quartier: true,
    type: true,
    nombrePiecesMin: true,
    meuble: true,
    surfaceMin: true,
  })
  .partial();
export type SearchCriteria = z.infer<typeof searchCriteriaSchema>;

// ── Assistant budget ─────────────────────────────────────────────────────────

export const budgetAssistantSchema = searchCriteriaSchema.extend({
  budget: z.coerce.number().int().min(RENT_MIN).max(RENT_MAX),
});
export type BudgetAssistantInput = z.infer<typeof budgetAssistantSchema>;

export const budgetAssistantResultSchema = z.object({
  fourchette: z.object({
    min: z.number().int(),
    cible: z.number().int(),
    max: z.number().int(),
  }),
  /** Loyer ≤ budget cible. */
  exactes: z.array(listingSummarySchema),
  /** Budget cible < loyer ≤ budget + 10 %. */
  approchantes: z.array(listingSummarySchema),
  totalExactes: z.number().int(),
  totalApprochantes: z.number().int(),
});
export type BudgetAssistantResult = z.infer<typeof budgetAssistantResultSchema>;

// ── Assistant solvabilité (règle du tiers + colocation) ──────────────────────

export const affordabilitySchema = z.object({
  revenuMensuel: z.coerce.number().int().positive(),
  commune: z.nativeEnum(Commune).optional(),
  type: z.nativeEnum(PropertyType).optional(),
});
export type AffordabilityInput = z.infer<typeof affordabilitySchema>;

export const affordabilityResultSchema = z.object({
  revenuMensuel: z.number().int(),
  loyerSoutenableSeul: z.number().int(),
  ratio: z.number(),
  loyerMedianZone: z.number().int(),
  echantillonZone: z.number().int(),
  colocationSuggeree: z.boolean(),
  budgetParTaille: z.array(z.number().int()),
  message: z.string(),
  exemples: z.array(listingSummarySchema),
});
export type AffordabilityResult = z.infer<typeof affordabilityResultSchema>;

// ── Recherches sauvegardées + alertes ───────────────────────────────────────

export const savedSearchSchema = z.object({
  label: z.string().trim().min(1, 'Donnez un nom à cette recherche').max(60),
  criteres: searchCriteriaSchema,
  alertesActives: z.boolean().default(true),
});
export type SavedSearchInput = z.infer<typeof savedSearchSchema>;

export const savedSearchUpdateSchema = z
  .object({
    label: z.string().trim().min(1).max(60).optional(),
    alertesActives: z.boolean().optional(),
  })
  .refine((v) => v.label !== undefined || v.alertesActives !== undefined, {
    message: 'Aucune modification fournie',
  });
export type SavedSearchUpdateInput = z.infer<typeof savedSearchUpdateSchema>;

export const savedSearchViewSchema = z.object({
  id: z.string().uuid(),
  label: z.string(),
  criteres: searchCriteriaSchema,
  alertesActives: z.boolean(),
  creeLe: z.string(),
  derniereVerification: z.string().nullable(),
  /** Nombre d'annonces trouvées par l'alerte et pas encore consultées. */
  nouveauxResultats: z.number().int(),
});
export type SavedSearchView = z.infer<typeof savedSearchViewSchema>;

export const savedSearchResultsSchema = z.object({
  recherche: savedSearchViewSchema,
  items: z.array(listingSummarySchema),
});
export type SavedSearchResults = z.infer<typeof savedSearchResultsSchema>;
