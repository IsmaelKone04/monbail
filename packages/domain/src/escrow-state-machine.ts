import { EscrowState } from './enums.js';

/**
 * Machine à états du séquestre monbail.
 *
 * ```
 * INITIEE
 *   └─ dépôt avance + caution ─────────────▶ PAIEMENT_EN_ATTENTE
 *         └─ confirmation opérateur + settlement ─▶ FONDS_SECURISES   [annonce: RESERVEE]
 *               ├─ locataire confirme l'entrée + délai de rétractation ─▶ AVANCE_LIBEREE
 *               │        └─ ─────────────────────────────────────────────▶ BAIL_ACTIF
 *               ├─ bien non conforme / rétractation ─▶ REMBOURSEMENT_LOCATAIRE ─▶ CLOTUREE
 *               └─ désaccord ─▶ LITIGE ─▶ (arbitrage) ─▶ AVANCE_LIBEREE | REMBOURSEMENT_LOCATAIRE
 * ```
 */
export const ESCROW_TRANSITIONS: Record<EscrowState, readonly EscrowState[]> = {
  [EscrowState.INITIEE]: [EscrowState.PAIEMENT_EN_ATTENTE, EscrowState.CLOTUREE],
  [EscrowState.PAIEMENT_EN_ATTENTE]: [
    EscrowState.FONDS_SECURISES,
    // Paiement Mobile Money échoué : le séquestre revient à INITIEE, le locataire
    // peut relancer un dépôt.
    EscrowState.INITIEE,
    EscrowState.REMBOURSEMENT_LOCATAIRE,
    EscrowState.CLOTUREE,
  ],
  [EscrowState.FONDS_SECURISES]: [
    EscrowState.AVANCE_LIBEREE,
    EscrowState.REMBOURSEMENT_LOCATAIRE,
    EscrowState.LITIGE,
  ],
  [EscrowState.AVANCE_LIBEREE]: [EscrowState.BAIL_ACTIF, EscrowState.LITIGE],
  [EscrowState.BAIL_ACTIF]: [EscrowState.LITIGE, EscrowState.CLOTUREE],
  [EscrowState.LITIGE]: [
    EscrowState.AVANCE_LIBEREE,
    EscrowState.REMBOURSEMENT_LOCATAIRE,
    EscrowState.CLOTUREE,
  ],
  [EscrowState.REMBOURSEMENT_LOCATAIRE]: [EscrowState.CLOTUREE],
  [EscrowState.CLOTUREE]: [],
};

/** Un état terminal n'autorise plus aucune transition. */
export function estEtatTerminal(state: EscrowState): boolean {
  return ESCROW_TRANSITIONS[state].length === 0;
}

export function transitionAutorisee(from: EscrowState, to: EscrowState): boolean {
  return ESCROW_TRANSITIONS[from].includes(to);
}

export class TransitionEscrowInvalide extends Error {
  constructor(
    public readonly from: EscrowState,
    public readonly to: EscrowState,
  ) {
    super(`Transition de séquestre invalide : ${from} → ${to}`);
    this.name = 'TransitionEscrowInvalide';
  }
}

/** Renvoie l'état cible si la transition est valide, sinon lève une erreur. */
export function appliquerTransition(from: EscrowState, to: EscrowState): EscrowState {
  if (!transitionAutorisee(from, to)) {
    throw new TransitionEscrowInvalide(from, to);
  }
  return to;
}

/** Événement métier déclenchant une transition, pour journalisation. */
export const EscrowEvenement = {
  DEPOT_INITIE: 'DEPOT_INITIE',
  PAIEMENT_CONFIRME: 'PAIEMENT_CONFIRME',
  PAIEMENT_ECHOUE: 'PAIEMENT_ECHOUE',
  ENTREE_CONFIRMEE: 'ENTREE_CONFIRMEE',
  RETRACTATION: 'RETRACTATION',
  BIEN_NON_CONFORME: 'BIEN_NON_CONFORME',
  LITIGE_OUVERT: 'LITIGE_OUVERT',
  ARBITRAGE_BAILLEUR: 'ARBITRAGE_BAILLEUR',
  ARBITRAGE_LOCATAIRE: 'ARBITRAGE_LOCATAIRE',
  BAIL_DEMARRE: 'BAIL_DEMARRE',
  CLOTURE: 'CLOTURE',
} as const;
export type EscrowEvenement = (typeof EscrowEvenement)[keyof typeof EscrowEvenement];
