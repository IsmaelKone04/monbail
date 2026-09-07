import { describe, expect, it } from 'vitest';
import { BoostOffer } from './enums.js';
import { BOOST_DUREE_JOURS, decouperTVA, finBoost, numeroRecu } from './pricing.js';

describe('decouperTVA', () => {
  it('sans TVA : HT = TTC', () => {
    const d = decouperTVA(12_000, 0);
    expect(d).toEqual({ montantHT: 12_000, montantTVA: 0, montantTTC: 12_000, tvaRate: 0 });
  });

  it('avec TVA 18 % : retrouve HT et TVA depuis le TTC', () => {
    const d = decouperTVA(11_800, 0.18);
    expect(d.montantHT).toBe(10_000);
    expect(d.montantTVA).toBe(1_800);
    expect(d.montantHT + d.montantTVA).toBe(d.montantTTC);
  });
});

describe('numeroRecu', () => {
  it('formate le compteur sur 5 chiffres', () => {
    expect(numeroRecu(2026, 1)).toBe('REC-2026-00001');
    expect(numeroRecu(2026, 12_345)).toBe('REC-2026-12345');
  });
});

describe('finBoost', () => {
  it('ajoute la durée de l’offre', () => {
    const debut = new Date('2026-09-03T00:00:00Z');
    const fin = finBoost(BoostOffer.MISE_EN_AVANT_14J, debut);
    expect((fin.getTime() - debut.getTime()) / 86_400_000).toBe(BOOST_DUREE_JOURS.MISE_EN_AVANT_14J);
  });
});
