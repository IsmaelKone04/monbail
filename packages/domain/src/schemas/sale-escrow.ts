import { z } from 'zod';
import { MobileMoneyOperator, SaleEscrowState } from '../enums.js';

/** L'acheteur ouvre un séquestre de vente sur une annonce de vente publiée. */
export const openSaleEscrowSchema = z.object({
  listingId: z.string().uuid(),
});
export type OpenSaleEscrowInput = z.infer<typeof openSaleEscrowSchema>;

/** Dépôt des arrhes via Mobile Money. */
export const fundArrhesSchema = z.object({
  saleEscrowId: z.string().uuid(),
  operator: z.nativeEnum(MobileMoneyOperator),
  payerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Numéro payeur invalide')),
});
export type FundArrhesInput = z.infer<typeof fundArrhesSchema>;

/** Le vendeur (ou un admin) enregistre la signature du compromis de vente. */
export const enregistrerCompromisSchema = z.object({
  saleEscrowId: z.string().uuid(),
  reference: z.string().trim().min(1).max(200).optional(),
});
export type EnregistrerCompromisInput = z.infer<typeof enregistrerCompromisSchema>;

/**
 * Un administrateur constate la signature de l'acte notarié. Déclenche la
 * libération du solde au vendeur (moins la commission).
 */
export const marquerActeNotarieSchema = z.object({
  saleEscrowId: z.string().uuid(),
  notaireNom: z.string().trim().min(2).max(200),
  notaireContact: z.string().trim().max(200).optional(),
  reference: z.string().trim().max(200).optional(),
});
export type MarquerActeNotarieInput = z.infer<typeof marquerActeNotarieSchema>;

export const annulerVenteSchema = z.object({
  saleEscrowId: z.string().uuid(),
  motif: z.string().trim().min(10).max(1000),
});
export type AnnulerVenteInput = z.infer<typeof annulerVenteSchema>;

/**
 * Calcule la ventilation d'un séquestre de vente. Montants **libres** : les
 * arrhes sont un pourcentage du prix affiché, la commission un pourcentage
 * (réduit) du prix, prélevée sur le solde libéré au vendeur.
 */
export interface SaleEscrowBreakdownParams {
  prixVente: number;
  /** Fraction du prix demandée en arrhes (ex. 0.10). */
  tauxArrhes: number;
  /** Fraction du prix prise en commission monbail (ex. 0.01). */
  tauxCommission: number;
  /** Frais de service fixe (dossier vérification foncière) payé par l'acheteur. */
  fraisServiceFixe: number;
  /** Part de la commission reversée au fonds de garantie (fraction). */
  tauxFondsGarantie: number;
}

export interface SaleEscrowBreakdown {
  prixVente: number;
  /** Arrhes déposées à l'ouverture (sécurisent l'engagement). */
  arrhes: number;
  fraisService: number;
  /** Ce que l'acheteur dépose à l'ouverture. */
  totalADeposer: number;
  commission: number;
  fondsGarantie: number;
  commissionNette: number;
  /** Solde restant dû par l'acheteur après les arrhes (versé chez le notaire). */
  soldeChezNotaire: number;
  /** Ce qui revient au vendeur sur les arrhes une fois l'acte signé. */
  netVendeurSurArrhes: number;
}

export function calculerSequestreVente(p: SaleEscrowBreakdownParams): SaleEscrowBreakdown {
  const arrhes = Math.round(p.prixVente * p.tauxArrhes);
  const commission = Math.round(p.prixVente * p.tauxCommission);
  const fondsGarantie = Math.round(commission * p.tauxFondsGarantie);
  return {
    prixVente: p.prixVente,
    arrhes,
    fraisService: p.fraisServiceFixe,
    totalADeposer: arrhes + p.fraisServiceFixe,
    commission,
    fondsGarantie,
    commissionNette: commission - fondsGarantie,
    soldeChezNotaire: p.prixVente - arrhes,
    netVendeurSurArrhes: Math.max(0, arrhes - commission),
  };
}

/** Vue détaillée d'un séquestre de vente renvoyée par l'API (`/sequestre-vente`). */
export interface SaleEscrowDetail {
  id: string;
  listingId: string;
  role: 'ACHETEUR' | 'VENDEUR';
  state: SaleEscrowState;
  prixVente: number;
  arrhes: number;
  fraisService: number;
  commission: number;
  totalADeposer: number;
  soldeChezNotaire: number;
  notaireNom: string | null;
  createdAt: string;
  updatedAt: string;
  paiements: Array<{
    id: string;
    purpose: string;
    amount: number;
    status: string;
    initiatedAt: string;
  }>;
  evenements: Array<{ de: string; vers: string; evenement: string; le: string }>;
}

export const saleEscrowSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  state: z.nativeEnum(SaleEscrowState),
  prixVente: z.number(),
  arrhes: z.number(),
  fraisService: z.number(),
  commission: z.number(),
  totalADeposer: z.number(),
  soldeChezNotaire: z.number(),
  creeLe: z.string(),
  majLe: z.string(),
});
export type SaleEscrow = z.infer<typeof saleEscrowSchema>;
