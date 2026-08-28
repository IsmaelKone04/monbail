import { LedgerDirection, type LedgerAccount } from './enums.js';

/**
 * Grand livre en **partie double**. Toute somme qui bouge est enregistrée comme
 * un ensemble d'écritures dont la somme des débits égale exactement la somme des
 * crédits (tolérance zéro — on est en francs CFA, entiers). Aucune écriture n'est
 * jamais modifiée ni supprimée : une correction est une écriture inverse.
 */
export interface LedgerEntryDraft {
  account: LedgerAccount;
  direction: LedgerDirection;
  /** Montant en francs CFA, entier strictement positif. */
  amountXof: number;
  /** Libellé métier court (ex. « dépôt séquestre », « commission monbail »). */
  reference: string;
}

export class LivreDesequilibreError extends Error {
  constructor(
    public readonly totalDebit: number,
    public readonly totalCredit: number,
  ) {
    super(
      `Grand livre déséquilibré : débit ${totalDebit} ≠ crédit ${totalCredit} (écart ${
        totalDebit - totalCredit
      })`,
    );
    this.name = 'LivreDesequilibreError';
  }
}

export function totalParDirection(
  entries: readonly LedgerEntryDraft[],
  direction: LedgerDirection,
): number {
  return entries
    .filter((e) => e.direction === direction)
    .reduce((somme, e) => somme + e.amountXof, 0);
}

/**
 * Vérifie qu'un lot d'écritures est équilibré et valide. Lève sinon.
 * À appeler **avant** toute insertion en base, dans la même transaction.
 */
export function assertLivreEquilibre(entries: readonly LedgerEntryDraft[]): void {
  if (entries.length < 2) {
    throw new LivreDesequilibreError(
      totalParDirection(entries, LedgerDirection.DEBIT),
      totalParDirection(entries, LedgerDirection.CREDIT),
    );
  }
  for (const e of entries) {
    if (!Number.isInteger(e.amountXof) || e.amountXof <= 0) {
      throw new RangeError(
        `Montant d'écriture invalide (${e.amountXof}) pour ${e.account} — entier positif attendu`,
      );
    }
  }
  const debit = totalParDirection(entries, LedgerDirection.DEBIT);
  const credit = totalParDirection(entries, LedgerDirection.CREDIT);
  if (debit !== credit) throw new LivreDesequilibreError(debit, credit);
}

/**
 * Construit la paire d'écritures d'un transfert simple entre deux comptes.
 * Convention : le compte débité **reçoit** la valeur, le compte crédité la **cède**
 * (comptabilité en partie double vue « côté trésorerie »).
 */
export function transfert(
  depuis: LedgerAccount,
  vers: LedgerAccount,
  amountXof: number,
  reference: string,
): LedgerEntryDraft[] {
  return [
    { account: vers, direction: LedgerDirection.DEBIT, amountXof, reference },
    { account: depuis, direction: LedgerDirection.CREDIT, amountXof, reference },
  ];
}

/** Solde net d'un compte sur un lot d'écritures (débit − crédit). */
export function soldeCompte(entries: readonly LedgerEntryDraft[], account: LedgerAccount): number {
  return entries
    .filter((e) => e.account === account)
    .reduce((s, e) => s + (e.direction === LedgerDirection.DEBIT ? e.amountXof : -e.amountXof), 0);
}
