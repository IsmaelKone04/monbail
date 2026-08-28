import { SaleEscrowState } from './enums.js';

/**
 * Machine à états du séquestre de **vente** immobilière.
 *
 * ```
 * INITIEE
 *   └─ acheteur dépose les arrhes ───────────▶ ARRHES_EN_ATTENTE
 *         └─ confirmation opérateur ──────────▶ ARRHES_SECURISEES
 *               ├─ compromis de vente signé ──▶ COMPROMIS_SIGNE
 *               │     └─ acte notarié constaté ▶ ACTE_NOTARIE
 *               │            └─ solde versé ───▶ FONDS_LIBERES ─▶ CLOTUREE
 *               └─ vente abandonnée ──────────▶ ANNULEE_REMBOURSEMENT ─▶ CLOTUREE
 *         (à tout moment : désaccord ─────────▶ LITIGE ─▶ FONDS_LIBERES | ANNULEE_REMBOURSEMENT)
 * ```
 *
 * Différences volontaires avec la location : montants **libres** (pas de plafond
 * loi 2019-576), jalons adossés à l'intervention du **notaire**, pas de caution
 * ni de loyer récurrent.
 */
export const SALE_ESCROW_TRANSITIONS: Record<SaleEscrowState, readonly SaleEscrowState[]> = {
  [SaleEscrowState.INITIEE]: [SaleEscrowState.ARRHES_EN_ATTENTE, SaleEscrowState.CLOTUREE],
  [SaleEscrowState.ARRHES_EN_ATTENTE]: [
    SaleEscrowState.ARRHES_SECURISEES,
    SaleEscrowState.ANNULEE_REMBOURSEMENT,
    SaleEscrowState.CLOTUREE,
  ],
  [SaleEscrowState.ARRHES_SECURISEES]: [
    SaleEscrowState.COMPROMIS_SIGNE,
    SaleEscrowState.ANNULEE_REMBOURSEMENT,
    SaleEscrowState.LITIGE,
  ],
  [SaleEscrowState.COMPROMIS_SIGNE]: [
    SaleEscrowState.ACTE_NOTARIE,
    SaleEscrowState.ANNULEE_REMBOURSEMENT,
    SaleEscrowState.LITIGE,
  ],
  [SaleEscrowState.ACTE_NOTARIE]: [SaleEscrowState.FONDS_LIBERES, SaleEscrowState.LITIGE],
  [SaleEscrowState.FONDS_LIBERES]: [SaleEscrowState.CLOTUREE],
  [SaleEscrowState.ANNULEE_REMBOURSEMENT]: [SaleEscrowState.CLOTUREE],
  [SaleEscrowState.LITIGE]: [
    SaleEscrowState.FONDS_LIBERES,
    SaleEscrowState.ANNULEE_REMBOURSEMENT,
    SaleEscrowState.CLOTUREE,
  ],
  [SaleEscrowState.CLOTUREE]: [],
};

export function transitionVenteAutorisee(from: SaleEscrowState, to: SaleEscrowState): boolean {
  return SALE_ESCROW_TRANSITIONS[from].includes(to);
}

export function saleEscrowEtatTerminal(state: SaleEscrowState): boolean {
  return SALE_ESCROW_TRANSITIONS[state].length === 0;
}

export class TransitionVenteInvalide extends Error {
  constructor(
    public readonly from: SaleEscrowState,
    public readonly to: SaleEscrowState,
  ) {
    super(`Transition de séquestre de vente invalide : ${from} → ${to}`);
    this.name = 'TransitionVenteInvalide';
  }
}

export function appliquerTransitionVente(
  from: SaleEscrowState,
  to: SaleEscrowState,
): SaleEscrowState {
  if (!transitionVenteAutorisee(from, to)) throw new TransitionVenteInvalide(from, to);
  return to;
}

export const SaleEscrowEvenement = {
  ARRHES_INITIEES: 'ARRHES_INITIEES',
  ARRHES_CONFIRMEES: 'ARRHES_CONFIRMEES',
  ARRHES_ECHOUEES: 'ARRHES_ECHOUEES',
  COMPROMIS_ENREGISTRE: 'COMPROMIS_ENREGISTRE',
  ACTE_CONSTATE: 'ACTE_CONSTATE',
  SOLDE_LIBERE: 'SOLDE_LIBERE',
  VENTE_ANNULEE: 'VENTE_ANNULEE',
  LITIGE_OUVERT: 'LITIGE_OUVERT',
  ARBITRAGE_VENDEUR: 'ARBITRAGE_VENDEUR',
  ARBITRAGE_ACHETEUR: 'ARBITRAGE_ACHETEUR',
  CLOTURE: 'CLOTURE',
} as const;
export type SaleEscrowEvenement = (typeof SaleEscrowEvenement)[keyof typeof SaleEscrowEvenement];
