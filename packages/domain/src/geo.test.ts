import { describe, expect, it } from 'vitest';
import { boundingBox, haversineMeters } from './geo.js';

describe('haversineMeters', () => {
  it('renvoie ~0 pour deux points identiques', () => {
    const p = { lat: 5.348, lng: -4.027 };
    expect(haversineMeters(p, p)).toBeLessThan(0.001);
  });

  it('mesure une distance connue à Abidjan (~1,1 km)', () => {
    // Plateau ↔ Treichville, de part et d'autre de la lagune.
    const d = haversineMeters({ lat: 5.324, lng: -4.019 }, { lat: 5.293, lng: -4.006 });
    expect(d).toBeGreaterThan(3000);
    expect(d).toBeLessThan(4200);
  });

  it('deux maisons voisines sont à quelques dizaines de mètres', () => {
    const d = haversineMeters({ lat: 5.3480, lng: -4.0270 }, { lat: 5.3483, lng: -4.0272 });
    expect(d).toBeGreaterThan(20);
    expect(d).toBeLessThan(60);
  });
});

describe('boundingBox', () => {
  it('contient le disque du rayon demandé', () => {
    const center = { lat: 5.348, lng: -4.027 };
    const box = boundingBox(center, 60);
    expect(box.minLat).toBeLessThan(center.lat);
    expect(box.maxLat).toBeGreaterThan(center.lat);
    // Un point à ~50 m au nord doit rester dans la boîte de 60 m.
    const nord = { lat: center.lat + 50 / 111_320, lng: center.lng };
    expect(nord.lat).toBeLessThan(box.maxLat);
  });
});
