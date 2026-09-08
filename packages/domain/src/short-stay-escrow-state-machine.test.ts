import { describe, expect, it } from 'vitest';
import { ShortStayEscrowState } from './enums.js';
import {
  SHORT_STAY_ESCROW_TRANSITIONS,
  TransitionSejourInvalide,
  appliquerTransitionSejour,
  shortStayEscrowEtatTerminal,
  transitionSejourAutorisee,
} from './short-stay-escrow-state-machine.js';

describe('machine à états du séquestre courte durée', () => {
  it('autorise le chemin nominal jusqu’à la clôture', () => {
    const chemin: ShortStayEscrowState[] = [
      ShortStayEscrowState.INITIEE,
      ShortStayEscrowState.PAIEMENT_EN_ATTENTE,
      ShortStayEscrowState.FONDS_SECURISES,
      ShortStayEscrowState.SEJOUR_EN_COURS,
      ShortStayEscrowState.FONDS_LIBERES,
      ShortStayEscrowState.CLOTUREE,
    ];
    for (let i = 0; i < chemin.length - 1; i++) {
      expect(transitionSejourAutorisee(chemin[i]!, chemin[i + 1]!)).toBe(true);
    }
  });

  it('refuse de libérer les fonds avant l’arrivée', () => {
    expect(
      transitionSejourAutorisee(
        ShortStayEscrowState.FONDS_SECURISES,
        ShortStayEscrowState.FONDS_LIBERES,
      ),
    ).toBe(false);
    expect(() =>
      appliquerTransitionSejour(ShortStayEscrowState.INITIEE, ShortStayEscrowState.SEJOUR_EN_COURS),
    ).toThrow(TransitionSejourInvalide);
  });

  it('permet l’annulation avec remboursement depuis les fonds sécurisés', () => {
    expect(
      transitionSejourAutorisee(
        ShortStayEscrowState.FONDS_SECURISES,
        ShortStayEscrowState.ANNULATION_REMBOURSEMENT,
      ),
    ).toBe(true);
  });

  it('rouvre INITIEE si le paiement échoue', () => {
    expect(
      transitionSejourAutorisee(
        ShortStayEscrowState.PAIEMENT_EN_ATTENTE,
        ShortStayEscrowState.INITIEE,
      ),
    ).toBe(true);
  });

  it('identifie CLOTUREE comme terminal', () => {
    expect(shortStayEscrowEtatTerminal(ShortStayEscrowState.CLOTUREE)).toBe(true);
    expect(shortStayEscrowEtatTerminal(ShortStayEscrowState.SEJOUR_EN_COURS)).toBe(false);
  });

  it('ne référence que des états connus', () => {
    const valides = new Set<string>(Object.values(ShortStayEscrowState));
    for (const [from, cibles] of Object.entries(SHORT_STAY_ESCROW_TRANSITIONS)) {
      expect(valides.has(from)).toBe(true);
      for (const c of cibles) expect(valides.has(c)).toBe(true);
    }
  });
});
