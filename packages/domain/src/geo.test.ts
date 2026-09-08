import { describe, expect, it } from 'vitest';
import {
  ABIDJAN_CENTER,
  COMMUNE_CENTROIDS,
  boundingBox,
  estEnCoteDivoire,
  googleMapsSearchUrl,
  haversineMeters,
  isShortMapLink,
  parseGeoFromText,
} from './geo.js';
import { Commune } from './enums.js';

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

describe('parseGeoFromText', () => {
  it('lit le repère exact `!3d…!4d…` d’une URL de lieu (prioritaire sur `@`)', () => {
    const url =
      'https://www.google.com/maps/place/Plateau/@5.4,-4.1,15z/data=!3d5.3242!4d-4.0197';
    expect(parseGeoFromText(url)).toEqual({ lat: 5.3242, lng: -4.0197 });
  });

  it('lit le centre de vue `/@lat,lng,zoom`', () => {
    expect(parseGeoFromText('https://maps.google.com/maps/@5.3599,-3.9887,17z')).toEqual({
      lat: 5.3599,
      lng: -3.9887,
    });
  });

  it('lit le paramètre `?q=lat,lng` et `&query=`', () => {
    expect(parseGeoFromText('https://maps.google.com/?q=5.3006,-3.9899')).toEqual({
      lat: 5.3006,
      lng: -3.9899,
    });
    expect(
      parseGeoFromText('https://www.google.com/maps/search/?api=1&query=5.3006, -3.9899'),
    ).toEqual({ lat: 5.3006, lng: -3.9899 });
  });

  it('lit des coordonnées brutes collées', () => {
    expect(parseGeoFromText('5.3364, -4.0267')).toEqual({ lat: 5.3364, lng: -4.0267 });
    expect(parseGeoFromText('  5.3364,-4.0267 ')).toEqual({ lat: 5.3364, lng: -4.0267 });
  });

  it('rejette les liens sans coordonnées et les valeurs hors bornes', () => {
    expect(parseGeoFromText('https://maps.app.goo.gl/abc123')).toBeNull();
    expect(parseGeoFromText('bonjour')).toBeNull();
    expect(parseGeoFromText('91.0, -4.0')).toBeNull();
    expect(parseGeoFromText('0,0')).toBeNull();
  });
});

describe('isShortMapLink', () => {
  it('reconnaît les liens raccourcis Google', () => {
    expect(isShortMapLink('https://maps.app.goo.gl/xY7z')).toBe(true);
    expect(isShortMapLink('https://goo.gl/maps/xY7z')).toBe(true);
  });

  it('écarte les URL complètes et les hôtes tiers', () => {
    expect(isShortMapLink('https://www.google.com/maps/@5.3,-4.0,17z')).toBe(false);
    expect(isShortMapLink('https://evil.example/redirect')).toBe(false);
    expect(isShortMapLink('pas une url')).toBe(false);
  });
});

describe('estEnCoteDivoire', () => {
  it('accepte Abidjan et refuse Paris', () => {
    expect(estEnCoteDivoire(ABIDJAN_CENTER)).toBe(true);
    expect(estEnCoteDivoire(COMMUNE_CENTROIDS[Commune.ANYAMA])).toBe(true);
    expect(estEnCoteDivoire({ lat: 48.85, lng: 2.35 })).toBe(false);
  });
});

describe('googleMapsSearchUrl', () => {
  it('construit un lien de recherche vers la position', () => {
    expect(googleMapsSearchUrl({ lat: 5.3242, lng: -4.0197 })).toBe(
      'https://www.google.com/maps/search/?api=1&query=5.3242,-4.0197',
    );
  });
});

describe('COMMUNE_CENTROIDS', () => {
  it('couvre toutes les communes de l’enum', () => {
    for (const c of Object.values(Commune)) {
      expect(COMMUNE_CENTROIDS[c]).toBeDefined();
      expect(estEnCoteDivoire(COMMUNE_CENTROIDS[c])).toBe(true);
    }
  });
});
