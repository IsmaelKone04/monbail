import { describe, expect, it } from 'vitest';
import { LocationVenteEscrowState } from './enums.js';
import {
  LOCATION_VENTE_ESCROW_TRANSITIONS,
  appliquerTransitionLocationVente,
  locationVenteEscrowEtatTerminal,
  TransitionLocationVenteInvalide,
  transitionLocationVenteAutorisee,
} from './location-vente-escrow-state-machine.js';

describe('machine à états du séquestre location-vente', () => {
  it('autorise le chemin nominal jusqu’à la clôture (option levée)', () => {
    const chemin: LocationVenteEscrowState[] = [
      LocationVenteEscrowState.INITIEE,
      LocationVenteEscrowState.PAIEMENT_EN_ATTENTE,
      LocationVenteEscrowState.FONDS_SECURISES,
      LocationVenteEscrowState.BAIL_ACTIF,
      LocationVenteEscrowState.OPTION_LEVEE,
      LocationVenteEscrowState.ACTE_NOTARIE,
      LocationVenteEscrowState.CLOTUREE,
    ];
    for (let i = 0; i < chemin.length - 1; i++) {
      expect(transitionLocationVenteAutorisee(chemin[i]!, chemin[i + 1]!)).toBe(true);
    }
  });

  it('autorise le chemin nominal jusqu’à la clôture (option non levée)', () => {
    expect(
      transitionLocationVenteAutorisee(
        LocationVenteEscrowState.BAIL_ACTIF,
        LocationVenteEscrowState.OPTION_EXPIREE,
      ),
    ).toBe(true);
    expect(
      transitionLocationVenteAutorisee(
        LocationVenteEscrowState.OPTION_EXPIREE,
        LocationVenteEscrowState.CLOTUREE,
      ),
    ).toBe(true);
  });

  it('autorise l’auto-boucle BAIL_ACTIF → BAIL_ACTIF (échéance payée)', () => {
    expect(
      transitionLocationVenteAutorisee(LocationVenteEscrowState.BAIL_ACTIF, LocationVenteEscrowState.BAIL_ACTIF),
    ).toBe(true);
  });

  it('refuse de sauter directement à l’acte notarié sans lever l’option', () => {
    expect(
      transitionLocationVenteAutorisee(
        LocationVenteEscrowState.BAIL_ACTIF,
        LocationVenteEscrowState.ACTE_NOTARIE,
      ),
    ).toBe(false);
    expect(() =>
      appliquerTransitionLocationVente(LocationVenteEscrowState.INITIEE, LocationVenteEscrowState.BAIL_ACTIF),
    ).toThrow(TransitionLocationVenteInvalide);
  });

  it('permet le litige depuis FONDS_SECURISES, BAIL_ACTIF et OPTION_LEVEE, et l’arbitrage dans les deux sens', () => {
    for (const from of [
      LocationVenteEscrowState.FONDS_SECURISES,
      LocationVenteEscrowState.BAIL_ACTIF,
      LocationVenteEscrowState.OPTION_LEVEE,
    ]) {
      expect(transitionLocationVenteAutorisee(from, LocationVenteEscrowState.LITIGE)).toBe(true);
    }
    expect(
      transitionLocationVenteAutorisee(LocationVenteEscrowState.LITIGE, LocationVenteEscrowState.BAIL_ACTIF),
    ).toBe(true);
    expect(
      transitionLocationVenteAutorisee(
        LocationVenteEscrowState.LITIGE,
        LocationVenteEscrowState.REMBOURSEMENT_LOCATAIRE,
      ),
    ).toBe(true);
  });

  it('identifie CLOTUREE comme seul état terminal', () => {
    expect(locationVenteEscrowEtatTerminal(LocationVenteEscrowState.CLOTUREE)).toBe(true);
    expect(locationVenteEscrowEtatTerminal(LocationVenteEscrowState.BAIL_ACTIF)).toBe(false);
  });

  it('ne référence que des états connus', () => {
    const valides = new Set<string>(Object.values(LocationVenteEscrowState));
    for (const [from, cibles] of Object.entries(LOCATION_VENTE_ESCROW_TRANSITIONS)) {
      expect(valides.has(from)).toBe(true);
      for (const c of cibles) expect(valides.has(c)).toBe(true);
    }
  });
});
