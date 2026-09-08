import { z } from 'zod';

/**
 * Numéro de téléphone ivoirien.
 * Format accepté : +2250700000000 / 002250700000000 / 0700000000 (10 chiffres).
 * Normalisé en `+225XXXXXXXXXX`.
 */
export const phoneCI = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.-]/g, ''))
  // Ancré des deux côtés, préfixe optionnel puis compte fixe de 10 chiffres :
  // pas de retour arrière catastrophique possible.
  // eslint-disable-next-line security/detect-unsafe-regex
  .pipe(z.string().regex(/^(?:\+?225|00225)?\d{10}$/, 'Numéro ivoirien invalide (10 chiffres)'))
  .transform((v) => {
    const digits = v.replace(/^\+?225|^00225/, '');
    return `+225${digits}`;
  });

export const password = z
  .string()
  .min(8, 'Au moins 8 caractères')
  .max(128)
  .regex(/[0-9]/, 'Au moins un chiffre')
  .regex(/[a-zA-Z]/, 'Au moins une lettre');

export const uuid = z.string().uuid();

export const geoPoint = z.object({
  lat: z.number().gte(-90).lte(90),
  lng: z.number().gte(-180).lte(180),
});
export type GeoPoint = z.infer<typeof geoPoint>;

/**
 * Corps de `POST /geo/resoudre` : une URL Google Maps (ou un lien court
 * `maps.app.goo.gl`) collée par l'utilisateur, à convertir en coordonnées.
 */
export const geoResolveSchema = z.object({
  url: z.string().trim().min(1, 'Collez un lien').max(2048),
});
export type GeoResolveInput = z.infer<typeof geoResolveSchema>;

export const geoResolveResultSchema = z.object({
  geo: geoPoint,
  /** `COORDONNEES` = lues directement dans le lien ; `LIEN_COURT` = après redirection serveur. */
  source: z.enum(['COORDONNEES', 'LIEN_COURT']),
  /** `false` si la position tombe hors de Côte d'Ivoire (affiché en avertissement). */
  dansLePays: z.boolean(),
});
export type GeoResolveResult = z.infer<typeof geoResolveResultSchema>;

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

export const moneyXOF = z
  .number()
  .int('Montant en francs CFA, sans décimales')
  .nonnegative();

/**
 * Date calendaire au format `AAAA-MM-JJ` (sans heure ni fuseau) — utilisée pour
 * les nuitées d'une réservation courte durée. Validée comme une vraie date.
 */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, 'Date invalide');
export type IsoDate = z.infer<typeof isoDate>;

/** Heure de la journée au format `HH:MM` (00:00 – 23:59). */
export const heureJour = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure attendue au format HH:MM');
