import { z } from 'zod';
import { Commune, PropertyCategory, PropertyType, TransactionType } from '../enums.js';

/** Filtre de consultation du baromètre. */
export const barometreQuerySchema = z.object({
  transactionType: z.nativeEnum(TransactionType).default(TransactionType.LOCATION),
  commune: z.nativeEnum(Commune).optional(),
  categorie: z.nativeEnum(PropertyCategory).optional(),
});
export type BarometreQuery = z.infer<typeof barometreQuerySchema>;

/** Indicateurs pour un couple (commune, type de bien). */
export const barometreLigneSchema = z.object({
  commune: z.nativeEnum(Commune),
  categorie: z.nativeEnum(PropertyCategory),
  propertyType: z.nativeEnum(PropertyType),
  echantillon: z.number().int(),
  /** Loyer (LOCATION) ou prix (VENTE) au m², médian. */
  prixM2Median: z.number(),
  prixM2Moyen: z.number(),
  /** Loyer mensuel médian (LOCATION) ou prix de vente médian (VENTE), en FCFA. */
  montantMedian: z.number().int(),
  montantMin: z.number().int(),
  montantMax: z.number().int(),
});
export type BarometreLigne = z.infer<typeof barometreLigneSchema>;

/** Synthèse d'une commune, toutes catégories confondues. */
export const barometreCommuneSchema = z.object({
  commune: z.nativeEnum(Commune),
  echantillon: z.number().int(),
  prixM2Median: z.number(),
  montantMedian: z.number().int(),
});
export type BarometreCommune = z.infer<typeof barometreCommuneSchema>;

export const barometreSchema = z.object({
  transactionType: z.nativeEnum(TransactionType),
  seuilEchantillon: z.number().int(),
  calculeLe: z.string().nullable(),
  communes: z.array(barometreCommuneSchema),
  lignes: z.array(barometreLigneSchema),
});
export type Barometre = z.infer<typeof barometreSchema>;
