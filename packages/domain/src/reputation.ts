/**
 * monbail Score — réputation portable, **100 % déterministe** (aucun ML).
 *
 * Le score part d'une base neutre et bouge d'un delta fixe à chaque fait avéré
 * (`ScoreEvent`). Chaque fait est idempotent (clé `factKey` côté base), donc le
 * score = base + Σ deltas, borné [0, 100]. Ce module est la **source unique** des
 * poids ; l'API ne fait qu'appliquer.
 */
import type { ScoreEventReason } from './enums.js';

export const SCORE_BASE = 50;
export const SCORE_MIN = 0;
export const SCORE_MAX = 100;

/** Poids par fait. Pour `ANCIENNETE`, c'est le poids d'UN mois (plafonné au calcul). */
export const POIDS_SCORE: Record<ScoreEventReason, number> = {
  KYC_VERIFIE: 15,
  ANCIENNETE: 1,
  TRANSACTION_ABOUTIE: 5,
  LITIGE_GAGNE: 3,
  LITIGE_PERDU: -12,
  SIGNALEMENT_FONDE: -20,
  MESSAGE_MASQUE: -2,
  REACTIVITE_CHAT: 2,
  ANNONCE_VERIFIEE_SUR_PLACE: 4,
  AJUSTEMENT_ADMIN: 0,
};

/** Bornes cumulées par motif : évite qu'un seul levier ne domine le score. */
export const PLAFOND_CONTRIBUTION: Partial<Record<ScoreEventReason, number>> = {
  ANCIENNETE: 12,
  TRANSACTION_ABOUTIE: 25,
  REACTIVITE_CHAT: 10,
  ANNONCE_VERIFIEE_SUR_PLACE: 12,
  MESSAGE_MASQUE: -20,
};

export interface ScoreEventLike {
  reason: ScoreEventReason;
  delta: number;
}

export interface ScoreLigne {
  reason: ScoreEventReason;
  /** Contribution nette de ce motif, après plafond. */
  contribution: number;
  occurrences: number;
}

export interface ScoreDetail {
  score: number;
  base: number;
  lignes: ScoreLigne[];
}

function appliquerPlafond(reason: ScoreEventReason, brut: number): number {
  const plafond = PLAFOND_CONTRIBUTION[reason];
  if (plafond === undefined) return brut;
  return plafond >= 0 ? Math.min(brut, plafond) : Math.max(brut, plafond);
}

export function detaillerScore(events: readonly ScoreEventLike[]): ScoreDetail {
  const parMotif = new Map<ScoreEventReason, { brut: number; occurrences: number }>();
  for (const e of events) {
    const cur = parMotif.get(e.reason) ?? { brut: 0, occurrences: 0 };
    cur.brut += e.delta;
    cur.occurrences += 1;
    parMotif.set(e.reason, cur);
  }

  const lignes: ScoreLigne[] = [];
  let total = SCORE_BASE;
  for (const [reason, { brut, occurrences }] of parMotif) {
    const contribution = appliquerPlafond(reason, brut);
    total += contribution;
    lignes.push({ reason, contribution, occurrences });
  }
  lignes.sort((a, b) => b.contribution - a.contribution);

  return {
    score: Math.max(SCORE_MIN, Math.min(SCORE_MAX, Math.round(total))),
    base: SCORE_BASE,
    lignes,
  };
}

export function calculerScore(events: readonly ScoreEventLike[]): number {
  return detaillerScore(events).score;
}

export const SCORE_SEUIL = {
  TRES_FIABLE: 80,
  FIABLE: 65,
  A_SURVEILLER: 35,
} as const;

/** Badges dérivés du seul score (les autres badges viennent du KYC / de l'agrément). */
export function badgesScore(score: number | null | undefined): string[] {
  if (score == null) return [];
  if (score >= SCORE_SEUIL.TRES_FIABLE) return ['TRES_FIABLE'];
  if (score >= SCORE_SEUIL.FIABLE) return ['FIABLE'];
  if (score < SCORE_SEUIL.A_SURVEILLER) return ['A_SURVEILLER'];
  return [];
}

export const SCORE_REASON_LABEL: Record<ScoreEventReason, string> = {
  KYC_VERIFIE: 'Identité vérifiée',
  ANCIENNETE: 'Ancienneté du compte',
  TRANSACTION_ABOUTIE: 'Transactions menées à terme',
  LITIGE_GAGNE: 'Litiges tranchés en votre faveur',
  LITIGE_PERDU: 'Litiges tranchés contre vous',
  SIGNALEMENT_FONDE: 'Signalements fondés vous visant',
  MESSAGE_MASQUE: 'Tentatives de partage de coordonnées',
  REACTIVITE_CHAT: 'Réactivité dans la messagerie',
  ANNONCE_VERIFIEE_SUR_PLACE: 'Annonces vérifiées sur place',
  AJUSTEMENT_ADMIN: 'Ajustement manuel',
};
