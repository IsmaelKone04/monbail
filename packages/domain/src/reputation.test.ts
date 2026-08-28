import { describe, expect, it } from 'vitest';
import { ScoreEventReason } from './enums.js';
import {
  SCORE_BASE,
  SCORE_MAX,
  SCORE_MIN,
  badgesScore,
  calculerScore,
  detaillerScore,
} from './reputation.js';

describe('calculerScore', () => {
  it('part de la base neutre sans événement', () => {
    expect(calculerScore([])).toBe(SCORE_BASE);
  });

  it('borne le score dans [0, 100]', () => {
    const bas = calculerScore([
      { reason: ScoreEventReason.SIGNALEMENT_FONDE, delta: -20 },
      { reason: ScoreEventReason.SIGNALEMENT_FONDE, delta: -20 },
      { reason: ScoreEventReason.LITIGE_PERDU, delta: -12 },
      { reason: ScoreEventReason.LITIGE_PERDU, delta: -12 },
    ]);
    expect(bas).toBe(SCORE_MIN);

    const haut = calculerScore([
      { reason: ScoreEventReason.KYC_VERIFIE, delta: 15 },
      { reason: ScoreEventReason.AJUSTEMENT_ADMIN, delta: 100 },
    ]);
    expect(haut).toBe(SCORE_MAX);
  });

  it('plafonne la contribution cumulée d’un même motif', () => {
    // 10 transactions × 5 = 50 brut, mais plafond TRANSACTION_ABOUTIE = 25.
    const events = Array.from({ length: 10 }, () => ({
      reason: ScoreEventReason.TRANSACTION_ABOUTIE,
      delta: 5,
    }));
    expect(calculerScore(events)).toBe(SCORE_BASE + 25);
  });
});

describe('detaillerScore', () => {
  it('agrège par motif et trie par contribution décroissante', () => {
    const d = detaillerScore([
      { reason: ScoreEventReason.KYC_VERIFIE, delta: 15 },
      { reason: ScoreEventReason.TRANSACTION_ABOUTIE, delta: 5 },
      { reason: ScoreEventReason.TRANSACTION_ABOUTIE, delta: 5 },
      { reason: ScoreEventReason.MESSAGE_MASQUE, delta: -2 },
    ]);
    expect(d.lignes[0]?.reason).toBe(ScoreEventReason.KYC_VERIFIE);
    const tx = d.lignes.find((l) => l.reason === ScoreEventReason.TRANSACTION_ABOUTIE);
    expect(tx?.occurrences).toBe(2);
    expect(tx?.contribution).toBe(10);
  });
});

describe('badgesScore', () => {
  it('classe selon les seuils', () => {
    expect(badgesScore(null)).toEqual([]);
    expect(badgesScore(85)).toEqual(['TRES_FIABLE']);
    expect(badgesScore(70)).toEqual(['FIABLE']);
    expect(badgesScore(50)).toEqual([]);
    expect(badgesScore(20)).toEqual(['A_SURVEILLER']);
  });
});
