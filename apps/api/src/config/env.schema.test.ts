import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'access_secret_min_16_chars',
  JWT_REFRESH_SECRET: 'refresh_secret_min_16_chars',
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
});
