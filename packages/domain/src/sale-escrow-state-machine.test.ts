import { describe, expect, it } from 'vitest';
import { SaleEscrowState } from './enums.js';
import {
  appliquerTransitionVente,
  SALE_ESCROW_TRANSITIONS,
  saleEscrowEtatTerminal,
  TransitionVenteInvalide,
  transitionVenteAutorisee,
} from './sale-escrow-state-machine.js';

describe('machine à états du séquestre de vente', () => {
  it('autorise le chemin nominal jusqu’à la clôture', () => {
    const chemin: SaleEscrowState[] = [
      SaleEscrowState.INITIEE,
      SaleEscrowState.ARRHES_EN_ATTENTE,
      SaleEscrowState.ARRHES_SECURISEES,
      SaleEscrowState.COMPROMIS_SIGNE,
      SaleEscrowState.ACTE_NOTARIE,
      SaleEscrowState.FONDS_LIBERES,
      SaleEscrowState.CLOTUREE,
    ];
    for (let i = 0; i < chemin.length - 1; i++) {
      expect(transitionVenteAutorisee(chemin[i]!, chemin[i + 1]!)).toBe(true);
    }
  });

  it('refuse de sauter la sécurisation des arrhes', () => {
    expect(
      transitionVenteAutorisee(SaleEscrowState.ARRHES_EN_ATTENTE, SaleEscrowState.COMPROMIS_SIGNE),
    ).toBe(false);
    expect(() =>
      appliquerTransitionVente(SaleEscrowState.INITIEE, SaleEscrowState.ACTE_NOTARIE),
    ).toThrow(TransitionVenteInvalide);
  });

  it('permet l’annulation avec remboursement à plusieurs étapes', () => {
    for (const from of [
      SaleEscrowState.ARRHES_EN_ATTENTE,
      SaleEscrowState.ARRHES_SECURISEES,
      SaleEscrowState.COMPROMIS_SIGNE,
    ]) {
      expect(transitionVenteAutorisee(from, SaleEscrowState.ANNULEE_REMBOURSEMENT)).toBe(true);
    }
  });

  it('identifie CLOTUREE comme terminal', () => {
    expect(saleEscrowEtatTerminal(SaleEscrowState.CLOTUREE)).toBe(true);
    expect(saleEscrowEtatTerminal(SaleEscrowState.ACTE_NOTARIE)).toBe(false);
  });

  it('ne référence que des états connus', () => {
    const valides = new Set<string>(Object.values(SaleEscrowState));
    for (const [from, cibles] of Object.entries(SALE_ESCROW_TRANSITIONS)) {
      expect(valides.has(from)).toBe(true);
      for (const c of cibles) expect(valides.has(c)).toBe(true);
    }
  });
});
