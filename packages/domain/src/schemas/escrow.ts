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
    .transform((v) => v.replace(/[\s.-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Numéro payeur invalide')),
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
export const arbitrageSchema = z
  .object({
    escrowId: z.string().uuid(),
    issue: z.enum(['LIBERER_BAILLEUR', 'REMBOURSER_LOCATAIRE', 'PARTAGE']),
    /** Part (0..1) revenant au bailleur en cas de PARTAGE. */
    partBailleur: z.number().min(0).max(1).optional(),
    motivation: z.string().trim().min(10).max(2000),
  })
  .superRefine((v, ctx) => {
    if (v.issue === 'PARTAGE' && v.partBailleur === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['partBailleur'],
        message: 'La part du bailleur est requise pour un partage',
      });
    }
  });
export type ArbitrageInput = z.infer<typeof arbitrageSchema>;

/**
 * Régularisation admin d'un versement sortant bloqué : on peut corriger le
 * numéro / l'opérateur Mobile Money du bénéficiaire avant de relancer l'envoi.
 */
export const relancerVersementSchema = z
  .object({
    operator: z.nativeEnum(MobileMoneyOperator).optional(),
    payerPhone: z
      .string()
      .trim()
      .regex(/^\+?\d{8,15}$/, 'Numéro Mobile Money invalide')
      .optional(),
  })
  .default({});
export type RelancerVersementInput = z.infer<typeof relancerVersementSchema>;

/**
 * Charge utile d'un webhook de paiement (simulateur et, à terme, PSP réels après
 * normalisation dans l'adaptateur). Le montant y figure : il est **recalculé et
 * comparé** côté serveur, jamais appliqué tel quel.
 */
export const paymentWebhookSchema = z.object({
  /** Identifiant unique de l'événement chez le prestataire (déduplication). */
  eventId: z.string().min(1).max(200),
  /** Référence du paiement transmise à l'initiation (`providerRef`). */
  providerRef: z.string().min(1).max(200),
  /**
   * `payment.succeeded` / `payment.failed` : le sens (encaissement, versement,
   * remboursement) est déterminé serveur par le `purpose` du `Payment` visé.
   */
  event: z.enum(['payment.succeeded', 'payment.failed']),
  amount: z.number().int().nonnegative(),
  currency: z.string().default('XOF'),
  operator: z.nativeEnum(MobileMoneyOperator).optional(),
  occurredAt: z.string(),
});
export type PaymentWebhookInput = z.infer<typeof paymentWebhookSchema>;

/** Vue détaillée d'un séquestre de location renvoyée par l'API (`/escrow`). */
export interface EscrowPaymentLine {
  id: string;
  purpose: string;
  amount: number;
  status: string;
  operator: string | null;
  initiatedAt: string;
  settledAt: string | null;
}

export interface EscrowEventLine {
  de: string;
  vers: string;
  evenement: string;
  le: string;
}

export interface EscrowDetail {
  id: string;
  listingId: string;
  role: 'LOCATAIRE' | 'PROPRIETAIRE';
  state: EscrowState;
  loyerMensuel: number;
  avance: number;
  caution: number;
  fraisService: number;
  commission: number;
  totalADeposer: number;
  netProprietaire: number;
  retractationDeadline: string | null;
  createdAt: string;
  updatedAt: string;
  paiements: EscrowPaymentLine[];
  evenements: EscrowEventLine[];
}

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
 * Calcule la ventilation d'un séquestre de location.
 * Le frais de service et la commission sont prélevés à la source (jamais facturés
 * après coup) — c'est la garantie anti-contournement du modèle (FB-10).
 * Le fonds de garantie est prélevé **sur la commission monbail**, il n'alourdit
 * pas ce que dépose le locataire.
 */
export interface EscrowBreakdownParams {
  loyerMensuel: number;
  avanceDemandee: number;
  cautionDemandee: number;
  /** Taux de commission séquestre (fraction, ex. 0.05). Réduit pour les agences. */
  tauxCommission: number;
  /** Frais de service fixe payé par le locataire (FCFA). */
  fraisServiceFixe: number;
  /** Part de la commission reversée au fonds de garantie (fraction, ex. 0.15). */
  tauxFondsGarantie: number;
}

export interface EscrowBreakdown {
  montantAvance: number;
  montantCaution: number;
  fraisService: number;
  /** Commission brute prélevée sur l'avance. */
  commission: number;
  /** Part de la commission versée au fonds de garantie. */
  fondsGarantie: number;
  /** Commission réellement conservée par monbail (commission − fonds de garantie). */
  commissionNette: number;
  /** Ce que le locataire dépose dans le séquestre. */
  totalADeposer: number;
  /** Ce qui est libéré au bailleur à l'entrée dans les lieux (avance nette). */
  netBailleurAvance: number;
}

export function calculerEscrow(p: EscrowBreakdownParams): EscrowBreakdown {
  const commission = Math.round(p.avanceDemandee * p.tauxCommission);
  const fondsGarantie = Math.round(commission * p.tauxFondsGarantie);
  return {
    montantAvance: p.avanceDemandee,
    montantCaution: p.cautionDemandee,
    fraisService: p.fraisServiceFixe,
    commission,
    fondsGarantie,
    commissionNette: commission - fondsGarantie,
    totalADeposer: p.avanceDemandee + p.cautionDemandee + p.fraisServiceFixe,
    netBailleurAvance: p.avanceDemandee - commission,
  };
}
