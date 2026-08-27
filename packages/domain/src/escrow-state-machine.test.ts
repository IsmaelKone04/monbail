import { describe, expect, it } from 'vitest';
import { EscrowState } from './enums.js';
import {
  appliquerTransition,
  ESCROW_TRANSITIONS,
  estEtatTerminal,
  TransitionEscrowInvalide,
  transitionAutorisee,
} from './escrow-state-machine.js';

describe('machine à états du séquestre', () => {
  it('autorise le chemin nominal', () => {
    expect(transitionAutorisee(EscrowState.INITIEE, EscrowState.PAIEMENT_EN_ATTENTE)).toBe(true);
    expect(
      transitionAutorisee(EscrowState.PAIEMENT_EN_ATTENTE, EscrowState.FONDS_SECURISES),
    ).toBe(true);
    expect(transitionAutorisee(EscrowState.FONDS_SECURISES, EscrowState.AVANCE_LIBEREE)).toBe(true);
    expect(transitionAutorisee(EscrowState.AVANCE_LIBEREE, EscrowState.BAIL_ACTIF)).toBe(true);
  });

  it('refuse une transition qui saute une étape', () => {
    expect(transitionAutorisee(EscrowState.INITIEE, EscrowState.FONDS_SECURISES)).toBe(false);
    expect(() => appliquerTransition(EscrowState.INITIEE, EscrowState.AVANCE_LIBEREE)).toThrow(
      TransitionEscrowInvalide,
    );
  });

  it('permet le remboursement depuis FONDS_SECURISES et le litige', () => {
    expect(
      transitionAutorisee(EscrowState.FONDS_SECURISES, EscrowState.REMBOURSEMENT_LOCATAIRE),
    ).toBe(true);
    expect(transitionAutorisee(EscrowState.FONDS_SECURISES, EscrowState.LITIGE)).toBe(true);
  });

  it('identifie CLOTUREE comme terminal', () => {
    expect(estEtatTerminal(EscrowState.CLOTUREE)).toBe(true);
    expect(estEtatTerminal(EscrowState.FONDS_SECURISES)).toBe(false);
  });

  it('ne référence que des états connus dans la table de transitions', () => {
    const valides = new Set<string>(Object.values(EscrowState));
    for (const [from, cibles] of Object.entries(ESCROW_TRANSITIONS)) {
      expect(valides.has(from)).toBe(true);
      for (const c of cibles) expect(valides.has(c)).toBe(true);
    }
  });
});
