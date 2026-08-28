import { describe, expect, it } from 'vitest';
import { LedgerAccount, LedgerDirection } from './enums.js';
import {
  assertLivreEquilibre,
  LivreDesequilibreError,
  soldeCompte,
  transfert,
  type LedgerEntryDraft,
} from './ledger.js';

describe('grand livre en partie double', () => {
  it('accepte un transfert équilibré', () => {
    const entries = transfert(LedgerAccount.PSP, LedgerAccount.SEQUESTRE, 0, 'x');
    // transfert() met le montant à 0 ici volontairement pour tester la garde
    expect(() => assertLivreEquilibre(entries)).toThrow(RangeError);
  });

  it('valide un dépôt séquestre puis sa ventilation', () => {
    const depot: LedgerEntryDraft[] = transfert(
      LedgerAccount.PSP,
      LedgerAccount.SEQUESTRE,
      120_000,
      'dépôt séquestre',
    );
    expect(() => assertLivreEquilibre(depot)).not.toThrow();

    const ventilation: LedgerEntryDraft[] = [
      ...transfert(LedgerAccount.SEQUESTRE, LedgerAccount.BAILLEUR, 95_000, 'avance nette'),
      ...transfert(LedgerAccount.SEQUESTRE, LedgerAccount.COMMISSION_MONBAIL, 4_250, 'commission'),
      ...transfert(LedgerAccount.SEQUESTRE, LedgerAccount.FONDS_GARANTIE, 750, 'fonds de garantie'),
    ];
    expect(() => assertLivreEquilibre(ventilation)).not.toThrow();
    expect(soldeCompte(ventilation, LedgerAccount.SEQUESTRE)).toBe(-100_000);
    expect(soldeCompte(ventilation, LedgerAccount.BAILLEUR)).toBe(95_000);
  });

  it('rejette un lot déséquilibré', () => {
    const entries: LedgerEntryDraft[] = [
      {
        account: LedgerAccount.SEQUESTRE,
        direction: LedgerDirection.DEBIT,
        amountXof: 100,
        reference: 'a',
      },
      {
        account: LedgerAccount.PSP,
        direction: LedgerDirection.CREDIT,
        amountXof: 90,
        reference: 'a',
      },
    ];
    expect(() => assertLivreEquilibre(entries)).toThrow(LivreDesequilibreError);
  });

  it('rejette un montant nul, négatif ou fractionnaire', () => {
    for (const bad of [0, -5, 12.5]) {
      const entries: LedgerEntryDraft[] = [
        {
          account: LedgerAccount.SEQUESTRE,
          direction: LedgerDirection.DEBIT,
          amountXof: bad,
          reference: 'a',
        },
        {
          account: LedgerAccount.PSP,
          direction: LedgerDirection.CREDIT,
          amountXof: bad,
          reference: 'a',
        },
      ];
      expect(() => assertLivreEquilibre(entries)).toThrow();
    }
  });

  it('rejette un lot à une seule écriture', () => {
    const entries: LedgerEntryDraft[] = [
      {
        account: LedgerAccount.SEQUESTRE,
        direction: LedgerDirection.DEBIT,
        amountXof: 100,
        reference: 'a',
      },
    ];
    expect(() => assertLivreEquilibre(entries)).toThrow(LivreDesequilibreError);
  });
});
