import { LocationVenteEscrowState } from './enums.js';

/**
 * Machine à états du séquestre **location-vente** (bail avec option d'achat).
 *
 * ```
 * INITIEE
 *   └─ dépôt avance + caution ─────────────▶ PAIEMENT_EN_ATTENTE
 *         └─ confirmation opérateur ────────▶ FONDS_SECURISES   [annonce: RESERVEE]
 *               ├─ acheteur-locataire confirme l'entrée ─▶ BAIL_ACTIF
 *               │        ├─ échéance payée (×N, auto-boucle) ─▶ BAIL_ACTIF
 *               │        ├─ option levée par l'acheteur ──────▶ OPTION_LEVEE
 *               │        │        └─ acte notarié constaté ───▶ ACTE_NOTARIE ─▶ CLOTUREE
 *               │        ├─ option non levée (délai expiré) ──▶ OPTION_EXPIREE ─▶ CLOTUREE
 *               │        └─ désaccord ───────────────────────▶ LITIGE
 *               ├─ bien non conforme ─▶ REMBOURSEMENT_LOCATAIRE ─▶ CLOTUREE
 *               └─ désaccord ─────────▶ LITIGE
 *         (LITIGE ─▶ arbitrage ─▶ BAIL_ACTIF | REMBOURSEMENT_LOCATAIRE)
 * ```
 *
 * Différence volontaire avec la vente : seul le crédit-achat déjà accumulé
 * transite par la plateforme à l'acte notarié — le solde (`prixConvenu -
 * montantCreditAchatAccumule`) est réglé hors plateforme, chez le notaire,
 * exactement comme le `soldeChezNotaire` de la vente classique.
 */
export const LOCATION_VENTE_ESCROW_TRANSITIONS: Record<
  LocationVenteEscrowState,
  readonly LocationVenteEscrowState[]
> = {
  [LocationVenteEscrowState.INITIEE]: [
    LocationVenteEscrowState.PAIEMENT_EN_ATTENTE,
    LocationVenteEscrowState.CLOTUREE,
  ],
  [LocationVenteEscrowState.PAIEMENT_EN_ATTENTE]: [
    LocationVenteEscrowState.FONDS_SECURISES,
    // Paiement Mobile Money échoué : retour à INITIEE, relance possible.
    LocationVenteEscrowState.INITIEE,
    LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE,
    LocationVenteEscrowState.CLOTUREE,
  ],
  [LocationVenteEscrowState.FONDS_SECURISES]: [
    LocationVenteEscrowState.BAIL_ACTIF,
    LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE,
    LocationVenteEscrowState.LITIGE,
  ],
  [LocationVenteEscrowState.BAIL_ACTIF]: [
    // Auto-boucle : chaque échéance mensuelle confirmée reste en BAIL_ACTIF.
    LocationVenteEscrowState.BAIL_ACTIF,
    LocationVenteEscrowState.OPTION_LEVEE,
    LocationVenteEscrowState.OPTION_EXPIREE,
    LocationVenteEscrowState.LITIGE,
    LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE,
  ],
  [LocationVenteEscrowState.OPTION_LEVEE]: [
    LocationVenteEscrowState.ACTE_NOTARIE,
    LocationVenteEscrowState.LITIGE,
  ],
  [LocationVenteEscrowState.ACTE_NOTARIE]: [LocationVenteEscrowState.CLOTUREE],
  [LocationVenteEscrowState.OPTION_EXPIREE]: [LocationVenteEscrowState.CLOTUREE],
  [LocationVenteEscrowState.LITIGE]: [
    LocationVenteEscrowState.BAIL_ACTIF,
    LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE,
    LocationVenteEscrowState.CLOTUREE,
  ],
  [LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE]: [LocationVenteEscrowState.CLOTUREE],
  [LocationVenteEscrowState.CLOTUREE]: [],
};

export function transitionLocationVenteAutorisee(
  from: LocationVenteEscrowState,
  to: LocationVenteEscrowState,
): boolean {
  return LOCATION_VENTE_ESCROW_TRANSITIONS[from].includes(to);
}

export function locationVenteEscrowEtatTerminal(state: LocationVenteEscrowState): boolean {
  return LOCATION_VENTE_ESCROW_TRANSITIONS[state].length === 0;
}

export class TransitionLocationVenteInvalide extends Error {
  constructor(
    public readonly from: LocationVenteEscrowState,
    public readonly to: LocationVenteEscrowState,
  ) {
    super(`Transition de séquestre location-vente invalide : ${from} → ${to}`);
    this.name = 'TransitionLocationVenteInvalide';
  }
}

export function appliquerTransitionLocationVente(
  from: LocationVenteEscrowState,
  to: LocationVenteEscrowState,
): LocationVenteEscrowState {
  if (!transitionLocationVenteAutorisee(from, to)) {
    throw new TransitionLocationVenteInvalide(from, to);
  }
  return to;
}

export const LocationVenteEvenement = {
  DEPOT_INITIE: 'DEPOT_INITIE',
  PAIEMENT_CONFIRME: 'PAIEMENT_CONFIRME',
  PAIEMENT_ECHOUE: 'PAIEMENT_ECHOUE',
  ENTREE_CONFIRMEE: 'ENTREE_CONFIRMEE',
  BIEN_NON_CONFORME: 'BIEN_NON_CONFORME',
  ECHEANCE_PAYEE: 'ECHEANCE_PAYEE',
  ECHEANCE_ECHOUEE: 'ECHEANCE_ECHOUEE',
  OPTION_LEVEE: 'OPTION_LEVEE',
  ACTE_CONSTATE: 'ACTE_CONSTATE',
  OPTION_EXPIREE: 'OPTION_EXPIREE',
  ANNULATION: 'ANNULATION',
  LITIGE_OUVERT: 'LITIGE_OUVERT',
  ARBITRAGE_BAILLEUR: 'ARBITRAGE_BAILLEUR',
  ARBITRAGE_LOCATAIRE: 'ARBITRAGE_LOCATAIRE',
  CLOTURE: 'CLOTURE',
} as const;
export type LocationVenteEvenement =
  (typeof LocationVenteEvenement)[keyof typeof LocationVenteEvenement];
