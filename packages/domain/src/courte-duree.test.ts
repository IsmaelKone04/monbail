import { describe, expect, it } from 'vitest';
import { CancellationPolicy } from './enums.js';
import {
  calculerEscrowSejour,
  calculerSejour,
  joursAvantArrivee,
  joursDeLIntervalle,
  nuitsEntre,
  politiqueRemboursement,
  sejoursSeChevauchent,
} from './courte-duree.js';

describe('nuitsEntre', () => {
  it('compte les nuits sur un intervalle demi-ouvert', () => {
    expect(nuitsEntre('2026-10-01', '2026-10-04')).toBe(3);
    expect(nuitsEntre('2026-10-01', '2026-10-02')).toBe(1);
  });
  it('renvoie 0 ou négatif pour des dates incohérentes', () => {
    expect(nuitsEntre('2026-10-04', '2026-10-01')).toBe(-3);
    expect(nuitsEntre('2026-10-01', '2026-10-01')).toBe(0);
  });
});

describe('sejoursSeChevauchent', () => {
  it('détecte un recouvrement', () => {
    expect(sejoursSeChevauchent('2026-10-01', '2026-10-05', '2026-10-04', '2026-10-08')).toBe(true);
  });
  it('autorise la rotation le jour même (départ = arrivée)', () => {
    expect(sejoursSeChevauchent('2026-10-01', '2026-10-05', '2026-10-05', '2026-10-09')).toBe(false);
    expect(sejoursSeChevauchent('2026-10-05', '2026-10-09', '2026-10-01', '2026-10-05')).toBe(false);
  });
  it('détecte l’inclusion complète', () => {
    expect(sejoursSeChevauchent('2026-10-01', '2026-10-10', '2026-10-03', '2026-10-04')).toBe(true);
  });
});

describe('joursDeLIntervalle', () => {
  it('énumère les jours bloqués', () => {
    expect(joursDeLIntervalle('2026-10-01', '2026-10-04')).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
    ]);
  });
});

describe('calculerSejour', () => {
  const tarif = { tarifJournee: 25_000 };

  it('facture nbNuits × tarif sans remise', () => {
    const d = calculerSejour(tarif, { nbNuits: 3 });
    expect(d).toMatchObject({ nbNuits: 3, sousTotal: 75_000, remiseSejourProlonge: 0, total: 75_000 });
  });

  it('applique la remise séjour prolongé au-delà du seuil', () => {
    const d = calculerSejour(
      { ...tarif, sejourProlongeSeuilNuits: 7, sejourProlongeRemisePct: 20 },
      { nbNuits: 10 },
    );
    expect(d.sousTotal).toBe(250_000);
    expect(d.remiseSejourProlonge).toBe(50_000);
    expect(d.total).toBe(200_000);
  });

  it('n’applique pas la remise sous le seuil', () => {
    const d = calculerSejour(
      { ...tarif, sejourProlongeSeuilNuits: 7, sejourProlongeRemisePct: 20 },
      { nbNuits: 5 },
    );
    expect(d.remiseSejourProlonge).toBe(0);
  });

  it('facture la demi-journée', () => {
    const d = calculerSejour({ ...tarif, tarifDemiJournee: 15_000 }, { nbNuits: 0, demiJournee: true });
    expect(d).toMatchObject({ demiJournee: true, total: 15_000, nbNuits: 0 });
  });
});

describe('calculerEscrowSejour', () => {
  it('ventile sans caution', () => {
    const b = calculerEscrowSejour({
      montantSejour: 100_000,
      tauxCommission: 0.08,
      fraisServiceFixe: 2_000,
      tauxFondsGarantie: 0.15,
    });
    expect(b.commission).toBe(8_000);
    expect(b.fondsGarantie).toBe(1_200);
    expect(b.commissionNette).toBe(6_800);
    expect(b.totalADeposer).toBe(102_000);
    expect(b.netHote).toBe(92_000);
    // conservation : dépôt = net hôte + commission nette + fonds garantie + frais service
    expect(b.netHote + b.commissionNette + b.fondsGarantie + b.fraisService).toBe(b.totalADeposer);
  });
});

describe('politiqueRemboursement', () => {
  const montants = { montantSejour: 100_000, fraisService: 2_000, tauxCommission: 0.08 };

  it('FLEXIBLE : intégral au-delà de 24 h', () => {
    const r = politiqueRemboursement(CancellationPolicy.FLEXIBLE, 3, montants);
    expect(r.remboursePct).toBe(100);
    expect(r.remboursementVoyageur).toBe(100_000);
    expect(r.versementHote).toBe(0);
    expect(r.produitMonbail).toBe(2_000);
  });

  it('MODEREE : 50 % entre 24 h et 5 jours', () => {
    const r = politiqueRemboursement(CancellationPolicy.MODEREE, 2, montants);
    expect(r.remboursePct).toBe(50);
    expect(r.remboursementVoyageur).toBe(50_000);
    // retenue 50 000 → commission 4 000 pour monbail, 46 000 pour l'hôte
    expect(r.versementHote).toBe(46_000);
    expect(r.produitMonbail).toBe(6_000);
    // conservation
    expect(r.remboursementVoyageur + r.versementHote + r.produitMonbail).toBe(
      montants.montantSejour + montants.fraisService,
    );
  });

  it('STRICTE : rien à moins de 7 jours', () => {
    const r = politiqueRemboursement(CancellationPolicy.STRICTE, 3, montants);
    expect(r.remboursePct).toBe(0);
    expect(r.remboursementVoyageur).toBe(0);
  });

  it('conserve la somme dans tous les paliers', () => {
    for (const p of Object.values(CancellationPolicy)) {
      for (const j of [-1, 0, 1, 3, 6, 10, 20]) {
        const r = politiqueRemboursement(p, j, montants);
        expect(r.remboursementVoyageur + r.versementHote + r.produitMonbail).toBe(102_000);
      }
    }
  });
});

describe('joursAvantArrivee', () => {
  it('compte les jours entiers restants', () => {
    const ref = new Date('2026-10-01T09:00:00.000Z');
    expect(joursAvantArrivee('2026-10-05', ref)).toBe(3);
    expect(joursAvantArrivee('2026-10-01', ref)).toBe(-1);
  });
});
