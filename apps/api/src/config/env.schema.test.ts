import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'access_secret_min_16_chars',
  JWT_REFRESH_SECRET: 'refresh_secret_min_16_chars',
  HASH_PEPPER: 'pepper_min_16_characters',
};

describe('validateEnv', () => {
  it('applique les valeurs par défaut', () => {
    const env = validateEnv(base);
    expect(env.API_PORT).toBe(3001);
    expect(env.PAYMENT_CURRENCY).toBe('XOF');
    expect(env.ESCROW_COMMISSION_RATE).toBe(0.05);
    expect(env.NODE_ENV).toBe('development');
  });

  it('coerce les nombres depuis des chaînes', () => {
    const env = validateEnv({ ...base, API_PORT: '4000', ESCROW_RETRACTATION_HOURS: '48' });
    expect(env.API_PORT).toBe(4000);
    expect(env.ESCROW_RETRACTATION_HOURS).toBe(48);
  });

  it('échoue si DATABASE_URL est absente', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: undefined })).toThrow(
      /Configuration d'environnement invalide/,
    );
  });

  it('échoue si un secret JWT est trop court', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'court' })).toThrow();
  });

  it('échoue si HASH_PEPPER est absent ou trop court', () => {
    expect(() => validateEnv({ ...base, HASH_PEPPER: undefined })).toThrow();
    expect(() => validateEnv({ ...base, HASH_PEPPER: 'court' })).toThrow();
  });

  it('applique les valeurs par défaut du stockage et d’argon2', () => {
    const env = validateEnv(base);
    expect(env.UPLOAD_URL_TTL).toBe(900);
    expect(env.UPLOAD_MAX_MB).toBe(10);
    expect(env.ARGON2_MEMORY_COST).toBe(19_456);
  });

  it('applique les valeurs par défaut du filigranage des photos', () => {
    const env = validateEnv(base);
    expect(env.LISTING_PHOTO_WIDTH).toBe(1600);
    expect(env.PHOTO_WORKER_CONCURRENCY).toBe(3);
    expect(env.WATERMARK_TEXT).toContain('monbail');
  });

  it('active les alertes des recherches sauvegardées par défaut', () => {
    expect(validateEnv(base).SAVED_SEARCH_ALERTS_ENABLED).toBe(true);
    expect(validateEnv({ ...base, SAVED_SEARCH_ALERTS_ENABLED: 'false' }).SAVED_SEARCH_ALERTS_ENABLED).toBe(
      false,
    );
  });

  it('active le recalcul du baromètre par défaut', () => {
    expect(validateEnv(base).BAROMETER_REFRESH_ENABLED).toBe(true);
    expect(validateEnv({ ...base, BAROMETER_REFRESH_ENABLED: 'false' }).BAROMETER_REFRESH_ENABLED).toBe(
      false,
    );
  });
});
