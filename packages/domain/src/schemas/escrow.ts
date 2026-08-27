import { z } from 'zod';
import { EscrowState, MobileMoneyOperator } from '../enums.js';

/** Le locataire initie un séquestre sur une annonce publiée. */
export const openEscrowSchema = z.object({
  listingId: z.string().uuid(),
});
export type OpenEscrowInput = z.infer<typeof openEscrowSchema>;

/** Dépôt de l'avance + caution via Mobile Money. */
export const fundEscrowSchema = z.object({
  escrowId: z.string().uuid(),
  operator: z.nativeEnum(MobileMoneyOperator),
  payerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, '')),
});
export type FundEscrowInput = z.infer<typeof fundEscrowSchema>;

/** Le locataire confirme (ou non) son entrée effective dans les lieux. */
export const confirmEntreeSchema = z.object({
  escrowId: z.string().uuid(),
  conforme: z.boolean(),
  commentaire: z.string().trim().max(1000).optional(),
});
export type ConfirmEntreeInput = z.infer<typeof confirmEntreeSchema>;

export const openLitigeSchema = z.object({
  escrowId: z.string().uuid(),
  motif: z.string().trim().min(10).max(1000),
  preuves: z.array(z.string().min(1)).max(10).default([]),
});
export type OpenLitigeInput = z.infer<typeof openLitigeSchema>;

/** Décision d'arbitrage admin sur un litige de séquestre. */
export const arbitrageSchema = z.object({
  escrowId: z.string().uuid(),
  issue: z.enum(['LIBERER_BAILLEUR', 'REMBOURSER_LOCATAIRE', 'PARTAGE']),
  /** Part (0..1) revenant au bailleur en cas de PARTAGE. */
  partBailleur: z.number().min(0).max(1).optional(),
  motivation: z.string().trim().min(10).max(2000),
});
export type ArbitrageInput = z.infer<typeof arbitrageSchema>;

export const escrowSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  state: z.nativeEnum(EscrowState),
  montantAvance: z.number(),
  montantCaution: z.number(),
  fraisService: z.number(),
  commission: z.number(),
  totalADeposer: z.number(),
  creeLe: z.string(),
  majLe: z.string(),
});
export type Escrow = z.infer<typeof escrowSchema>;

/**
 * Calcule la ventilation d'un séquestre.
 * Le frais de service et la commission sont prélevés à la source (jamais facturés
 * après coup) — c'est la garantie anti-contournement du modèle (FB-10).
 */
export interface EscrowBreakdownParams {
  loyerMensuel: number;
  avanceDemandee: number;
  cautionDemandee: number;
  /** Taux de commission séquestre (fraction, ex. 0.05). Réduit pour les agences. */
  tauxCommission: number;
  /** Frais de service fixe payé par le locataire (FCFA). */
  fraisServiceFixe: number;
}

export interface EscrowBreakdown {
  montantAvance: number;
  montantCaution: number;
  fraisService: number;
  commission: number;
  /** Ce que le locataire dépose dans le séquestre. */
  totalADeposer: number;
  /** Ce qui est libéré au bailleur à l'entrée dans les lieux (avance nette). */
  netBailleurAvance: number;
}

export function calculerEscrow(p: EscrowBreakdownParams): EscrowBreakdown {
  const commission = Math.round(p.avanceDemandee * p.tauxCommission);
  return {
    montantAvance: p.avanceDemandee,
    montantCaution: p.cautionDemandee,
    fraisService: p.fraisServiceFixe,
    commission,
    totalADeposer: p.avanceDemandee + p.cautionDemandee + p.fraisServiceFixe,
    netBailleurAvance: p.avanceDemandee - commission,
  };
}
