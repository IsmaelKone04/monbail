import { Commune } from './enums.js';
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

// ── Saisie de la position par carte / lien Google Maps ───────────────────────
//
// La saisie de latitude / longitude brutes est trop technique pour la cible
// (trafic à dominante mobile). L'utilisateur place un repère sur une carte, ou
// colle un lien Google Maps ; ces fonctions extraient les coordonnées du lien.

/** Centre de carte par défaut : Plateau, Abidjan. */
export const ABIDJAN_CENTER: GeoPoint = { lat: 5.3364, lng: -4.0267 };

/**
 * Centroïde approximatif de chaque commune du Grand Abidjan couverte par le MVP.
 * Sert uniquement à centrer la carte de saisie quand le bailleur choisit sa
 * commune — la position réelle est ensuite affinée au repère.
 */
export const COMMUNE_CENTROIDS: Record<Commune, GeoPoint> = {
  [Commune.COCODY]: { lat: 5.3599, lng: -3.9887 },
  [Commune.YOPOUGON]: { lat: 5.3372, lng: -4.0846 },
  [Commune.MARCORY]: { lat: 5.3006, lng: -3.9899 },
  [Commune.KOUMASSI]: { lat: 5.2903, lng: -3.9469 },
  [Commune.TREICHVILLE]: { lat: 5.2928, lng: -4.0044 },
  [Commune.ABOBO]: { lat: 5.4304, lng: -4.0159 },
  [Commune.ADJAME]: { lat: 5.3648, lng: -4.0270 },
  [Commune.PLATEAU]: { lat: 5.3242, lng: -4.0197 },
  [Commune.PORT_BOUET]: { lat: 5.2560, lng: -3.9264 },
  [Commune.ATTECOUBE]: { lat: 5.3369, lng: -4.0397 },
  [Commune.BINGERVILLE]: { lat: 5.3548, lng: -3.8869 },
  [Commune.SONGON]: { lat: 5.3167, lng: -4.2500 },
  [Commune.ANYAMA]: { lat: 5.4944, lng: -4.0517 },
};

/** Fenêtre géographique large de la Côte d'Ivoire (contrôle de plausibilité, non bloquant). */
const CI_BOUNDS = { minLat: 4.1, maxLat: 10.9, minLng: -8.7, maxLng: -2.4 };

/** La position tombe-t-elle grossièrement en Côte d'Ivoire ? (avertissement, pas un rejet). */
export function estEnCoteDivoire(geo: GeoPoint): boolean {
  return (
    geo.lat >= CI_BOUNDS.minLat &&
    geo.lat <= CI_BOUNDS.maxLat &&
    geo.lng >= CI_BOUNDS.minLng &&
    geo.lng <= CI_BOUNDS.maxLng
  );
}

function pointValide(lat: number, lng: number): GeoPoint | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

/**
 * Extrait `{lat,lng}` d'un lien Google Maps collé (ou de coordonnées brutes).
 * Gère les formes courantes :
 *   - `.../@5.3599,-3.9887,17z`               (centre de la vue)
 *   - `...!3d5.3599!4d-3.9887`                 (repère exact du lieu — prioritaire)
 *   - `?q=5.3599,-3.9887` / `&query=` / `&ll=` (paramètres)
 *   - `/place/5.3599,-3.9887` / `/dir/...`
 *   - `5.3599, -3.9887`                        (texte brut)
 * Renvoie `null` si aucune coordonnée exploitable, ou si elle est hors bornes.
 * Ne déréférence pas les liens courts (`maps.app.goo.gl`) — voir `isShortMapLink`.
 */
export function parseGeoFromText(input: string): GeoPoint | null {
  const s = decodeURIComponentSafe(input.trim());
  if (!s) return null;

  // Chaque motif capture lat puis lng. Quantificateurs bornés : pas de ReDoS.
  const patterns: RegExp[] = [
    /!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/,
    /@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/,
    /[?&#](?:q|query|ll|sll|center|destination|daddr)=(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/i,
    /\/(?:place|dir|search)\/(-?\d{1,3}(?:\.\d+)?),\+?(-?\d{1,3}(?:\.\d+)?)/i,
    /^(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/,
  ];

  for (const re of patterns) {
    const m = re.exec(s);
    if (m) {
      const point = pointValide(Number.parseFloat(m[1] as string), Number.parseFloat(m[2] as string));
      if (point) return point;
    }
  }
  return null;
}

function decodeURIComponentSafe(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** `[hôte, chemin]` d'une URL http(s), sans dépendre de `URL` (absent du lib ES2022). */
function splitHttpUrl(input: string): { host: string; path: string } | null {
  const m = /^https?:\/\/([^/?#\s]+)([^?#\s]*)/i.exec(input.trim());
  if (!m) return null;
  return { host: (m[1] as string).toLowerCase(), path: m[2] as string };
}

const SHORT_LINK_HOSTS = new Set(['maps.app.goo.gl', 'maps.google.com']);

/**
 * Le lien est-il un lien Google Maps « raccourci », qui ne porte pas les
 * coordonnées et doit être suivi (redirection HTTP) pour les obtenir ?
 * La résolution se fait côté serveur (`POST /geo/resoudre`) : le navigateur ne
 * peut pas lire l'URL de destination d'une redirection cross-origin.
 */
export function isShortMapLink(input: string): boolean {
  const u = splitHttpUrl(input);
  if (!u) return false;
  if (u.host === 'goo.gl' || u.host === 'g.co') return u.path.startsWith('/maps');
  return SHORT_LINK_HOSTS.has(u.host);
}

/** Lien « ouvrir dans Google Maps » vers une position (boutons web & mobile). */
export function googleMapsSearchUrl(geo: GeoPoint): string {
  return `https://www.google.com/maps/search/?api=1&query=${geo.lat},${geo.lng}`;
}
