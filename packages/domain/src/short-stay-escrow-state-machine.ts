import { ShortStayEscrowState } from './enums.js';

/**
 * Machine à états du séquestre de **courte durée** (type hôtel).
 *
 * ```
 * INITIEE
 *   └─ voyageur paie le séjour ──────────────▶ PAIEMENT_EN_ATTENTE
 *         └─ confirmation opérateur ─────────▶ FONDS_SECURISES   [réservation: CONFIRMEE]
 *               ├─ arrivée confirmée ────────▶ SEJOUR_EN_COURS
 *               │     └─ +24 h sans litige ──▶ FONDS_LIBERES ─▶ CLOTUREE
 *               ├─ annulation (barème) ──────▶ ANNULATION_REMBOURSEMENT ─▶ CLOTUREE
 *               └─ désaccord ────────────────▶ LITIGE ─▶ FONDS_LIBERES | ANNULATION_REMBOURSEMENT
 * ```
 *
 * Différences volontaires avec la location longue : **pas de caution**, pas de
 * délai de rétractation (le barème d'annulation le remplace), libération unique à
 * l'arrivée + tampon de 24 h.
 */
export const SHORT_STAY_ESCROW_TRANSITIONS: Record<
  ShortStayEscrowState,
  readonly ShortStayEscrowState[]
> = {
  [ShortStayEscrowState.INITIEE]: [
    ShortStayEscrowState.PAIEMENT_EN_ATTENTE,
    ShortStayEscrowState.CLOTUREE,
  ],
  [ShortStayEscrowState.PAIEMENT_EN_ATTENTE]: [
    ShortStayEscrowState.FONDS_SECURISES,
    ShortStayEscrowState.INITIEE,
    ShortStayEscrowState.ANNULATION_REMBOURSEMENT,
    ShortStayEscrowState.CLOTUREE,
  ],
  [ShortStayEscrowState.FONDS_SECURISES]: [
    ShortStayEscrowState.SEJOUR_EN_COURS,
    ShortStayEscrowState.ANNULATION_REMBOURSEMENT,
    ShortStayEscrowState.LITIGE,
  ],
  [ShortStayEscrowState.SEJOUR_EN_COURS]: [
    ShortStayEscrowState.FONDS_LIBERES,
    ShortStayEscrowState.LITIGE,
  ],
  [ShortStayEscrowState.FONDS_LIBERES]: [ShortStayEscrowState.CLOTUREE],
  [ShortStayEscrowState.ANNULATION_REMBOURSEMENT]: [ShortStayEscrowState.CLOTUREE],
  [ShortStayEscrowState.LITIGE]: [
    ShortStayEscrowState.FONDS_LIBERES,
    ShortStayEscrowState.ANNULATION_REMBOURSEMENT,
    ShortStayEscrowState.CLOTUREE,
  ],
  [ShortStayEscrowState.CLOTUREE]: [],
};

export function transitionSejourAutorisee(
  from: ShortStayEscrowState,
  to: ShortStayEscrowState,
): boolean {
  return SHORT_STAY_ESCROW_TRANSITIONS[from].includes(to);
}

export function shortStayEscrowEtatTerminal(state: ShortStayEscrowState): boolean {
  return SHORT_STAY_ESCROW_TRANSITIONS[state].length === 0;
}

export class TransitionSejourInvalide extends Error {
  constructor(
    public readonly from: ShortStayEscrowState,
    public readonly to: ShortStayEscrowState,
  ) {
    super(`Transition de séquestre courte durée invalide : ${from} → ${to}`);
    this.name = 'TransitionSejourInvalide';
  }
}

export function appliquerTransitionSejour(
  from: ShortStayEscrowState,
  to: ShortStayEscrowState,
): ShortStayEscrowState {
  if (!transitionSejourAutorisee(from, to)) throw new TransitionSejourInvalide(from, to);
  return to;
}

export const ShortStayEscrowEvenement = {
  DEPOT_INITIE: 'DEPOT_INITIE',
  PAIEMENT_CONFIRME: 'PAIEMENT_CONFIRME',
  PAIEMENT_ECHOUE: 'PAIEMENT_ECHOUE',
  ARRIVEE_CONFIRMEE: 'ARRIVEE_CONFIRMEE',
  SEJOUR_LIBERE: 'SEJOUR_LIBERE',
  ANNULATION_VOYAGEUR: 'ANNULATION_VOYAGEUR',
  ANNULATION_HOTE: 'ANNULATION_HOTE',
  LITIGE_OUVERT: 'LITIGE_OUVERT',
  ARBITRAGE_HOTE: 'ARBITRAGE_HOTE',
  ARBITRAGE_VOYAGEUR: 'ARBITRAGE_VOYAGEUR',
  CLOTURE: 'CLOTURE',
} as const;
export type ShortStayEscrowEvenement =
  (typeof ShortStayEscrowEvenement)[keyof typeof ShortStayEscrowEvenement];
