import type { GeoPoint } from './schemas/common.js';

const EARTH_RADIUS_M = 6_371_000;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Distance en mètres entre deux points GPS (formule de haversine).
 * Utilisée pour l'anti-doublon géographique des annonces dans les quartiers
 * non desservis par la CIE/SODECI (pas de numéro de compteur pour dédoublonner).
 */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/**
 * Fenêtre lat/lng qui contient à coup sûr le disque de rayon `meters` autour du
 * centre. Sert de pré-filtre SQL avant le calcul exact de haversine.
 */
export function boundingBox(center: GeoPoint, meters: number): BoundingBox {
  const latDelta = (meters / EARTH_RADIUS_M) * (180 / Math.PI);
  const cosLat = Math.max(0.01, Math.cos(toRad(center.lat)));
  const lngDelta = latDelta / cosLat;
  return {
    minLat: center.lat - latDelta,
    maxLat: center.lat + latDelta,
    minLng: center.lng - lngDelta,
    maxLng: center.lng + lngDelta,
  };
}
