import { z } from 'zod';
import {
  BoostOffer,
  BoostStatus,
  MobileMoneyOperator,
  ReceiptType,
  SalePackStatus,
  SalePackTaskStatus,
} from '../enums.js';

// ── Tarifs (public) ─────────────────────────────────────────────────────────

export const tarifsSchema = z.object({
  escrowCommissionRate: z.number(),
  escrowServiceFee: z.number().int(),
  saleCommissionRate: z.number(),
  saleServiceFee: z.number().int(),
  boost: z.record(
    z.object({ montant: z.number().int(), dureeJours: z.number().int(), libelle: z.string() }),
  ),
  salePackPrice: z.number().int(),
  tvaRate: z.number(),
  devise: z.string(),
});
export type Tarifs = z.infer<typeof tarifsSchema>;

export const updatePricingSchema = z
  .object({
    escrowCommissionRate: z.number().min(0).max(1).optional(),
    escrowServiceFee: z.number().int().min(0).optional(),
    saleCommissionRate: z.number().min(0).max(1).optional(),
    saleServiceFee: z.number().int().min(0).optional(),
    boostRemontee7jPrice: z.number().int().min(0).optional(),
    boostMiseEnAvant14jPrice: z.number().int().min(0).optional(),
    boostUrgent30jPrice: z.number().int().min(0).optional(),
    salePackPrice: z.number().int().min(0).optional(),
    tvaRate: z.number().min(0).max(1).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Aucune modification' });
export type UpdatePricingInput = z.infer<typeof updatePricingSchema>;

// ── Boost d'annonce ─────────────────────────────────────────────────────────

export const buyBoostSchema = z.object({
  offer: z.nativeEnum(BoostOffer),
  operator: z.nativeEnum(MobileMoneyOperator),
  payerPhone: z
    .string()
    .trim()
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Numéro Mobile Money invalide')),
});
export type BuyBoostInput = z.infer<typeof buyBoostSchema>;

export const boostSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  listingTitre: z.string(),
  offer: z.nativeEnum(BoostOffer),
  offreLibelle: z.string(),
  montant: z.number().int(),
  status: z.nativeEnum(BoostStatus),
  startsAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
});
export type BoostView = z.infer<typeof boostSchema>;

// ── Pack vente sécurisée ────────────────────────────────────────────────────

export const buySalePackSchema = z.object({
  operator: z.nativeEnum(MobileMoneyOperator),
  payerPhone: z
    .string()
    .trim()
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Numéro Mobile Money invalide')),
});
export type BuySalePackInput = z.infer<typeof buySalePackSchema>;

export const salePackTaskUpdateSchema = z
  .object({
    verifFonciereStatus: z.nativeEnum(SalePackTaskStatus).optional(),
    verifFonciereNote: z.string().trim().max(2000).optional(),
    photosProStatus: z.nativeEnum(SalePackTaskStatus).optional(),
    photosProNote: z.string().trim().max(2000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Aucune modification' });
export type SalePackTaskUpdateInput = z.infer<typeof salePackTaskUpdateSchema>;

export const salePackSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  listingTitre: z.string(),
  montant: z.number().int(),
  status: z.nativeEnum(SalePackStatus),
  verifFonciereStatus: z.nativeEnum(SalePackTaskStatus),
  verifFonciereNote: z.string().nullable(),
  photosProStatus: z.nativeEnum(SalePackTaskStatus),
  photosProNote: z.string().nullable(),
  boostExpiresAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type SalePackView = z.infer<typeof salePackSchema>;

// ── Reçus ───────────────────────────────────────────────────────────────────

export const receiptSchema = z.object({
  id: z.string().uuid(),
  numero: z.string(),
  type: z.nativeEnum(ReceiptType),
  typeLibelle: z.string(),
  lignes: z.array(z.object({ libelle: z.string(), montantHT: z.number().int() })),
  montantHT: z.number().int(),
  montantTVA: z.number().int(),
  montantTTC: z.number().int(),
  tvaRate: z.number(),
  devise: z.string(),
  emisLe: z.string(),
  beneficiaire: z.string(),
});
export type ReceiptView = z.infer<typeof receiptSchema>;

export const receiptListItemSchema = receiptSchema.pick({
  id: true,
  numero: true,
  type: true,
  typeLibelle: true,
  montantTTC: true,
  devise: true,
  emisLe: true,
});
export type ReceiptListItem = z.infer<typeof receiptListItemSchema>;
