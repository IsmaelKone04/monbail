import { z } from 'zod';
import { ScoreEventReason } from '../enums.js';

// ── monbail Score (vue usager) ───────────────────────────────────────────────

export const scoreLigneSchema = z.object({
  reason: z.nativeEnum(ScoreEventReason),
  libelle: z.string(),
  contribution: z.number().int(),
  occurrences: z.number().int().nonnegative(),
});

export const scoreDetailSchema = z.object({
  score: z.number().int().min(0).max(100),
  base: z.number().int(),
  badges: z.array(z.string()),
  lignes: z.array(scoreLigneSchema),
  calculeLe: z.string().nullable(),
});
export type ScoreDetailView = z.infer<typeof scoreDetailSchema>;

// ── Page transparence (publique, agrégats arrondis) ──────────────────────────

export const transparenceSchema = z.object({
  genereLe: z.string(),
  annoncesPubliees: z.number().int().nonnegative(),
  annoncesVerifiees: z.number().int().nonnegative(),
  comptesVerifies: z.number().int().nonnegative(),
  transactionsSecurisees: z.number().int().nonnegative(),
  /** Montant total passé en séquestre, arrondi à la centaine de milliers. */
  montantSequestreCumule: z.number().int().nonnegative(),
  litigesOuverts: z.number().int().nonnegative(),
  litigesResolus: z.number().int().nonnegative(),
  delaiMedianResolutionJours: z.number().nonnegative().nullable(),
  arnaquesBloquees: z.number().int().nonnegative(),
  fondsGarantieSolde: z.number().int(),
});
export type Transparence = z.infer<typeof transparenceSchema>;

// ── Tableau de bord modération (admin) ───────────────────────────────────────

export const moderationDashboardSchema = z.object({
  kycEnAttente: z.number().int().nonnegative(),
  agencesEnAttente: z.number().int().nonnegative(),
  annoncesAModerer: z.number().int().nonnegative(),
  signalementsOuverts: z.number().int().nonnegative(),
  litigesOuverts: z.number().int().nonnegative(),
  ticketsOuverts: z.number().int().nonnegative(),
  ticketsUrgents: z.number().int().nonnegative(),
  grandLivreEquilibre: z.boolean(),
  transactionsEnRevue: z.number().int().nonnegative(),
});
export type ModerationDashboard = z.infer<typeof moderationDashboardSchema>;
