/**
 * Barème et calculs de monétisation (M9). Source unique des durées de boost, du
 * découpage HT / TVA / TTC des reçus et de la construction des lignes de reçu.
 *
 * Les **montants** (prix des boosts, du pack, taux de commission, taux de TVA)
 * viennent de la config serveur (`PricingConfig`, surchargée par l'environnement)
 * — jamais codés en dur ici.
 */
import type { BoostOffer, ReceiptType } from './enums.js';

/** Durée d'un boost, en jours, par offre. */
export const BOOST_DUREE_JOURS: Record<BoostOffer, number> = {
  REMONTEE_7J: 7,
  MISE_EN_AVANT_14J: 14,
  URGENT_30J: 30,
};

export const BOOST_OFFER_LABEL: Record<BoostOffer, string> = {
  REMONTEE_7J: 'Remontée en tête · 7 jours',
  MISE_EN_AVANT_14J: 'Mise en avant · 14 jours',
  URGENT_30J: 'Badge Urgent · 30 jours',
};

export const RECEIPT_TYPE_LABEL: Record<ReceiptType, string> = {
  COMMISSION_SEQUESTRE_LOCATION: 'Commission de séquestre (location)',
  COMMISSION_SEQUESTRE_VENTE: 'Commission de séquestre (vente)',
  COMMISSION_SEQUESTRE_LOCATION_VENTE: 'Commission de séquestre (location-vente)',
  BOOST_ANNONCE: 'Mise en avant d’annonce',
  PACK_VENTE_SECURISEE: 'Pack vente sécurisée',
};

export interface TarifsPublics {
  escrowCommissionRate: number;
  escrowServiceFee: number;
  saleCommissionRate: number;
  saleServiceFee: number;
  boost: Record<BoostOffer, { montant: number; dureeJours: number; libelle: string }>;
  salePackPrice: number;
  tvaRate: number;
  devise: string;
}

export interface LigneReçu {
  libelle: string;
  montantHT: number;
}

export interface DecoupageTVA {
  montantHT: number;
  montantTVA: number;
  montantTTC: number;
  tvaRate: number;
}

/**
 * À partir d'un montant **TTC** encaissé et d'un taux de TVA, retrouve le HT et
 * la TVA. `tvaRate = 0` ⇒ HT = TTC, TVA = 0 (monbail non assujetti).
 */
export function decouperTVA(montantTTC: number, tvaRate: number): DecoupageTVA {
  if (tvaRate <= 0) {
    return { montantHT: montantTTC, montantTVA: 0, montantTTC, tvaRate: 0 };
  }
  const montantHT = Math.round(montantTTC / (1 + tvaRate));
  return {
    montantHT,
    montantTVA: montantTTC - montantHT,
    montantTTC,
    tvaRate,
  };
}

/** Numéro de reçu séquentiel : `REC-<année>-<compteur sur 5 chiffres>`. */
export function numeroRecu(annee: number, sequence: number): string {
  return `REC-${annee}-${String(sequence).padStart(5, '0')}`;
}

/** Date de fin d'un boost à partir de sa date de départ. */
export function finBoost(offer: BoostOffer, depart: Date): Date {
  return new Date(depart.getTime() + BOOST_DUREE_JOURS[offer] * 86_400_000);
}
