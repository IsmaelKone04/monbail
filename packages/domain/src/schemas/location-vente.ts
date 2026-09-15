import { z } from 'zod';
import { LocationVenteEscrowState, MobileMoneyOperator } from '../enums.js';

/** L'acheteur-locataire ouvre un séquestre location-vente sur une annonce publiée. */
export const openLocationVenteEscrowSchema = z.object({
  listingId: z.string().uuid(),
});
export type OpenLocationVenteEscrowInput = z.infer<typeof openLocationVenteEscrowSchema>;

/** Dépôt de l'avance + caution via Mobile Money (entrée dans les lieux). */
export const fundLocationVenteEscrowSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
  operator: z.nativeEnum(MobileMoneyOperator),
  payerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Numéro payeur invalide')),
});
export type FundLocationVenteEscrowInput = z.infer<typeof fundLocationVenteEscrowSchema>;

/** L'acheteur-locataire confirme (ou non) son entrée effective dans les lieux. */
export const confirmEntreeLocationVenteSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
  conforme: z.boolean(),
  commentaire: z.string().trim().max(1000).optional(),
});
export type ConfirmEntreeLocationVenteInput = z.infer<typeof confirmEntreeLocationVenteSchema>;

/**
 * Paiement d'une échéance mensuelle — déclenché manuellement par
 * l'acheteur-locataire (pas de prélèvement automatique en V1).
 */
export const payerEcheanceLocationVenteSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
  operator: z.nativeEnum(MobileMoneyOperator),
  payerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Numéro payeur invalide')),
});
export type PayerEcheanceLocationVenteInput = z.infer<typeof payerEcheanceLocationVenteSchema>;

/** L'acheteur-locataire déclare lever l'option d'achat avant l'échéance du délai. */
export const leverOptionSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
});
export type LeverOptionInput = z.infer<typeof leverOptionSchema>;

/**
 * Un administrateur constate la signature de l'acte notarié. Déclenche la
 * libération du crédit-achat accumulé au vendeur — le solde restant dû est
 * réglé hors plateforme, chez le notaire.
 */
export const marquerActeNotarieLocationVenteSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
  notaireNom: z.string().trim().min(2).max(200),
  notaireContact: z.string().trim().max(200).optional(),
  reference: z.string().trim().max(200).optional(),
});
export type MarquerActeNotarieLocationVenteInput = z.infer<
  typeof marquerActeNotarieLocationVenteSchema
>;

/**
 * Constat (admin ou acheteur-locataire) que le délai d'option est dépassé sans
 * levée — aucun cron : la clôture reste une action explicite en V1.
 */
export const constaterOptionExpireeSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
});
export type ConstaterOptionExpireeInput = z.infer<typeof constaterOptionExpireeSchema>;

export const annulerLocationVenteSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
  motif: z.string().trim().min(10).max(1000),
});
export type AnnulerLocationVenteInput = z.infer<typeof annulerLocationVenteSchema>;

export const openLitigeLocationVenteSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
  motif: z.string().trim().min(10).max(1000),
  preuves: z.array(z.string().min(1)).max(10).default([]),
});
export type OpenLitigeLocationVenteInput = z.infer<typeof openLitigeLocationVenteSchema>;

/**
 * `issue` reprend les valeurs de l'enum Prisma partagé `DisputeDecision` :
 * `LIBERER_PROPRIETAIRE` (litige tranché en faveur du bailleur — le bail
 * reprend normalement) ou `REMBOURSER_LOCATAIRE` (le séquestre rembourse
 * l'acheteur-locataire et se clôture).
 */
export const arbitrageLocationVenteSchema = z.object({
  locationVenteEscrowId: z.string().uuid(),
  issue: z.enum(['LIBERER_PROPRIETAIRE', 'REMBOURSER_LOCATAIRE']),
  motivation: z.string().trim().min(10).max(2000),
});
export type ArbitrageLocationVenteInput = z.infer<typeof arbitrageLocationVenteSchema>;

/**
 * Ventilation de l'ouverture d'un séquestre location-vente (avance + caution),
 * **sans commission** — contrairement à la location classique, la commission
 * monbail n'est prélevée qu'une seule fois, mensuellement, sur chaque échéance
 * (voir `calculerEcheanceLocationVente`). Le montant intégral de l'avance est
 * donc libéré au bailleur à l'entrée dans les lieux.
 */
export interface LocationVenteOuvertureParams {
  loyerMensuel: number;
  avanceDemandee: number;
  cautionDemandee: number;
  /** Frais de service fixe payé par l'acheteur-locataire (FCFA). */
  fraisServiceFixe: number;
}

export interface LocationVenteOuvertureBreakdown {
  loyerMensuel: number;
  montantAvance: number;
  montantCaution: number;
  fraisService: number;
  /** Ce que l'acheteur-locataire dépose à l'ouverture. */
  totalADeposer: number;
  /** Intégralement libéré au bailleur à l'entrée dans les lieux. */
  netBailleurAvance: number;
}

export function calculerOuvertureLocationVente(
  p: LocationVenteOuvertureParams,
): LocationVenteOuvertureBreakdown {
  return {
    loyerMensuel: p.loyerMensuel,
    montantAvance: p.avanceDemandee,
    montantCaution: p.cautionDemandee,
    fraisService: p.fraisServiceFixe,
    totalADeposer: p.avanceDemandee + p.cautionDemandee + p.fraisServiceFixe,
    netBailleurAvance: p.avanceDemandee,
  };
}

/**
 * Ventilation d'une échéance mensuelle : une part disclosée du loyer est
 * créditée (détenue en séquestre) vers le prix d'achat convenu, la commission
 * monbail est prélevée sur cette même échéance, le reste est versé net au
 * bailleur.
 */
export interface LocationVenteEcheanceParams {
  loyerMensuel: number;
  /** Part du loyer créditée vers le prix d'achat, en pourcentage entier (0-100). */
  partAchatPourcentage: number;
  /** Taux de commission séquestre (fraction, ex. 0.05). */
  tauxCommission: number;
}

export interface LocationVenteEcheanceBreakdown {
  loyerMensuel: number;
  /** Part créditée vers le prix d'achat — détenue en séquestre, pas versée. */
  creditAchat: number;
  commission: number;
  /** Versé net au bailleur ce mois-ci. */
  netProprietaire: number;
}

export function calculerEcheanceLocationVente(
  p: LocationVenteEcheanceParams,
): LocationVenteEcheanceBreakdown {
  const creditAchat = Math.round((p.loyerMensuel * p.partAchatPourcentage) / 100);
  const commission = Math.round(p.loyerMensuel * p.tauxCommission);
  return {
    loyerMensuel: p.loyerMensuel,
    creditAchat,
    commission,
    netProprietaire: p.loyerMensuel - creditAchat - commission,
  };
}

/**
 * Une échéance dont le solde net versé au bailleur serait nul ou négatif
 * n'est jamais acceptée — à la différence du clamp silencieux à zéro déjà
 * présent dans `calculerSequestreVente`, une échéance invalide doit échouer
 * explicitement (l'annonce ne devrait normalement jamais permettre une telle
 * combinaison, `LOCATION_VENTE_PART_ACHAT_MAX_PCT` la borne à la saisie).
 */
export function echeanceLocationVenteValide(b: LocationVenteEcheanceBreakdown): boolean {
  return b.netProprietaire > 0;
}

/** Libération du crédit-achat accumulé à la levée de l'option (acte notarié). */
export interface LocationVenteLiberationParams {
  prixConvenu: number;
  montantCreditAchatAccumule: number;
}

export interface LocationVenteLiberationBreakdown {
  /** Réglé hors plateforme, chez le notaire. */
  soldeChezNotaire: number;
  /** Libéré au vendeur depuis le séquestre. */
  montantLibereVendeur: number;
}

export function calculerLiberationOptionLevee(
  p: LocationVenteLiberationParams,
): LocationVenteLiberationBreakdown {
  return {
    soldeChezNotaire: Math.max(0, p.prixConvenu - p.montantCreditAchatAccumule),
    montantLibereVendeur: p.montantCreditAchatAccumule,
  };
}

/** Vue détaillée d'un séquestre location-vente renvoyée par l'API. */
export interface LocationVenteDetail {
  id: string;
  listingId: string;
  role: 'ACHETEUR_LOCATAIRE' | 'BAILLEUR';
  state: LocationVenteEscrowState;
  loyerMensuel: number;
  avance: number;
  caution: number;
  fraisService: number;
  prixConvenu: number;
  partAchatPourcentage: number;
  dureeOptionMois: number;
  montantCreditAchatAccumule: number;
  nombreEcheancesPayees: number;
  totalADeposer: number;
  dateLimiteOption: string | null;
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

export const locationVenteEscrowSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  state: z.nativeEnum(LocationVenteEscrowState),
  loyerMensuel: z.number(),
  montantAvance: z.number(),
  montantCaution: z.number(),
  fraisService: z.number(),
  prixConvenu: z.number(),
  partAchatPourcentage: z.number(),
  dureeOptionMois: z.number(),
  montantCreditAchatAccumule: z.number(),
  totalADeposer: z.number(),
  creeLe: z.string(),
  majLe: z.string(),
});
export type LocationVenteEscrow = z.infer<typeof locationVenteEscrowSchema>;
