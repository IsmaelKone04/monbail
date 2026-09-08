import { describe, expect, it } from 'vitest';
import {
  availabilityBlockSchema,
  courteDureeTermsSchema,
  createReservationSchema,
  fundReservationSchema,
  reservationDecisionSchema,
} from './reservation.js';

const listingId = '11111111-1111-1111-1111-111111111111';

describe('courteDureeTermsSchema', () => {
  it('applique les valeurs par défaut d’horaires et de politique', () => {
    const r = courteDureeTermsSchema.parse({ tarifJournee: 25_000, capaciteVoyageurs: 2 });
    expect(r.heureArriveeDebut).toBe('14:00');
    expect(r.heureDepart).toBe('11:00');
    expect(r.politiqueAnnulation).toBe('MODEREE');
    expect(r.sejourMinNuits).toBe(1);
  });

  it('refuse une durée max inférieure à la durée min', () => {
    const r = courteDureeTermsSchema.safeParse({
      tarifJournee: 25_000,
      capaciteVoyageurs: 2,
      sejourMinNuits: 5,
      sejourMaxNuits: 2,
    });
    expect(r.success).toBe(false);
  });

  it('exige seuil ET remise de séjour prolongé, ou aucun', () => {
    expect(
      courteDureeTermsSchema.safeParse({
        tarifJournee: 25_000,
        capaciteVoyageurs: 2,
        sejourProlongeSeuilNuits: 7,
      }).success,
    ).toBe(false);
  });
});

describe('createReservationSchema', () => {
  it('accepte un séjour d’au moins une nuit', () => {
    const r = createReservationSchema.safeParse({
      listingId,
      dateArrivee: '2026-11-01',
      dateDepart: '2026-11-04',
      nbVoyageurs: 2,
    });
    expect(r.success).toBe(true);
  });

  it('refuse un séjour de zéro nuit', () => {
    const r = createReservationSchema.safeParse({
      listingId,
      dateArrivee: '2026-11-01',
      dateDepart: '2026-11-01',
      nbVoyageurs: 2,
    });
    expect(r.success).toBe(false);
  });

  it('refuse une date mal formée', () => {
    const r = createReservationSchema.safeParse({
      listingId,
      dateArrivee: '01/11/2026',
      dateDepart: '2026-11-04',
      nbVoyageurs: 2,
    });
    expect(r.success).toBe(false);
  });
});

describe('availabilityBlockSchema', () => {
  it('refuse une fin antérieure au début', () => {
    expect(
      availabilityBlockSchema.safeParse({ dateDebut: '2026-11-10', dateFin: '2026-11-05' }).success,
    ).toBe(false);
  });
});

describe('reservationDecisionSchema', () => {
  it('accepte une décision valide', () => {
    expect(
      reservationDecisionSchema.safeParse({
        reservationId: listingId,
        decision: 'ACCEPTER',
      }).success,
    ).toBe(true);
  });
});

describe('fundReservationSchema', () => {
  it('normalise le numéro payeur', () => {
    const r = fundReservationSchema.parse({
      reservationId: listingId,
      operator: 'WAVE',
      payerPhone: '+225 07 00 00 00 00',
    });
    expect(r.payerPhone).toBe('+2250700000000');
  });
});
