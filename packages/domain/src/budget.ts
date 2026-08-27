import { AFFORDABILITY_RATIO, BUDGET_TOLERANCE } from './constants.js';

/**
 * Assistant budget intelligent.
 * À partir d'un budget cible, calcule la fourchette de recherche et classe une
 * annonce en correspondance exacte / approchante / hors budget.
 */

export interface BudgetRange {
  /** Borne basse de recherche (FCFA). */
  min: number;
  /** Budget cible (FCFA). */
  cible: number;
  /** Borne haute de recherche (FCFA). */
  max: number;
}

export type BudgetMatch = 'EXACT' | 'APPROCHANT' | 'HORS_BUDGET';

/**
 * Fourchette de recherche : le locataire peut voir des biens jusqu'à
 * `tolerance` en dessous et au-dessus de son budget cible.
 */
export function budgetRange(budgetCible: number, tolerance = BUDGET_TOLERANCE): BudgetRange {
  if (budgetCible <= 0) {
    return { min: 0, cible: 0, max: 0 };
  }
  return {
    min: Math.round(budgetCible * (1 - tolerance)),
    cible: Math.round(budgetCible),
    max: Math.round(budgetCible * (1 + tolerance)),
  };
}

/**
 * Classe un loyer par rapport à un budget cible.
 * - EXACT       : loyer ≤ budget cible
 * - APPROCHANT  : loyer dans ± tolérance autour du budget cible
 * - HORS_BUDGET : au-delà
 */
export function classerLoyer(
  loyer: number,
  budgetCible: number,
  tolerance = BUDGET_TOLERANCE,
): BudgetMatch {
  const { min, cible, max } = budgetRange(budgetCible, tolerance);
  if (loyer <= cible && loyer >= min) return 'EXACT';
  if (loyer <= cible) return 'EXACT'; // moins cher que le budget : toujours exact
  if (loyer <= max) return 'APPROCHANT';
  return 'HORS_BUDGET';
}

/** Loyer mensuel soutenable selon la règle du tiers du revenu. */
export function loyerSoutenable(revenuMensuel: number, ratio = AFFORDABILITY_RATIO): number {
  if (revenuMensuel <= 0) return 0;
  return Math.round(revenuMensuel * ratio);
}

/**
 * Indique si une colocation devrait être suggérée : le budget soutenable seul
 * est insuffisant par rapport au loyer médian observé dans la zone visée.
 */
export function suggererColocation(params: {
  revenuMensuel: number;
  loyerMedianZone: number;
  ratio?: number;
}): boolean {
  const budget = loyerSoutenable(params.revenuMensuel, params.ratio);
  return budget > 0 && params.loyerMedianZone > 0 && budget < params.loyerMedianZone * 0.8;
}

export interface RankedListing {
  id: string;
  loyer: number;
}

export interface RankedResult<T extends RankedListing> {
  correspondancesExactes: T[];
  correspondancesApprochantes: T[];
}

/**
 * Répartit et trie une liste d'annonces selon leur adéquation au budget.
 * Les correspondances exactes sont triées par loyer décroissant (meilleur
 * rapport à budget constant), les approchantes par écart croissant au budget.
 */
export function repartirParBudget<T extends RankedListing>(
  listings: T[],
  budgetCible: number,
  tolerance = BUDGET_TOLERANCE,
): RankedResult<T> {
  const exactes: T[] = [];
  const approchantes: T[] = [];

  for (const listing of listings) {
    const match = classerLoyer(listing.loyer, budgetCible, tolerance);
    if (match === 'EXACT') exactes.push(listing);
    else if (match === 'APPROCHANT') approchantes.push(listing);
  }

  exactes.sort((a, b) => b.loyer - a.loyer);
  approchantes.sort(
    (a, b) => Math.abs(a.loyer - budgetCible) - Math.abs(b.loyer - budgetCible),
  );

  return { correspondancesExactes: exactes, correspondancesApprochantes: approchantes };
}
