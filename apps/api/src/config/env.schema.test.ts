import { describe, expect, it } from 'vitest';
import { assertProductionHardening, validateEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'access_secret_min_16_chars',
  JWT_REFRESH_SECRET: 'refresh_secret_min_16_chars',
  HASH_PEPPER: 'pepper_min_16_characters',
  PAYMENT_WEBHOOK_SECRET: 'webhook_secret_min_16_chars',
};

/** Environnement de production plausible et durci. */
const prodBase = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://monbail:S3cure-DB-p4ss-9f2a@db.internal:5432/monbail',
  JWT_ACCESS_SECRET: 'a'.repeat(20) + 'ACCESS-1a2b3c4d5e6f7g8h',
  JWT_REFRESH_SECRET: 'b'.repeat(20) + 'REFRESH-9z8y7x6w5v4u3t2s',
  HASH_PEPPER: 'c'.repeat(20) + 'PEPPER-q1w2e3r4t5y6u7i8',
  S3_SECRET_KEY: 'minio-prod-9d8c7b6a5f4e3d2c',
  PAYMENT_WEBHOOK_SECRET: 'd'.repeat(20) + 'WEBHOOK-k9j8h7g6f5d4s3a2',
  CORS_ORIGINS: 'https://monbail.ci',
  API_PUBLIC_URL: 'https://api.monbail.ci',
  PAYMENT_RETURN_URL: 'https://monbail.ci/compte/sequestres',
  PAYMENT_PROVIDER: 'cinetpay',
  CINETPAY_API_KEY: 'cp-prod-api-key-123456',
  CINETPAY_SITE_ID: '5885221',
  CINETPAY_SECRET_KEY: 'cp-prod-secret-key-abcdef',
  CINETPAY_TRANSFER_PASSWORD: 'cp-prod-transfer-pass-abcdef',
  WEB_APP_URL: 'https://monbail.ci',
  SMS_PROVIDER: 'orange',
  ORANGE_SMS_CLIENT_ID: 'orange-client-id',
  ORANGE_SMS_CLIENT_SECRET: 'orange-client-secret',
  ORANGE_SMS_SENDER: '+2250700000000',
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

  it('expose Swagger par défaut, désactivable', () => {
    expect(validateEnv(base).SWAGGER_ENABLED).toBe(true);
    expect(validateEnv({ ...base, SWAGGER_ENABLED: 'false' }).SWAGGER_ENABLED).toBe(false);
  });

  it('applique les valeurs par défaut de limitation de débit', () => {
    const env = validateEnv(base);
    expect(env.THROTTLE_LIMIT).toBe(120);
    expect(env.THROTTLE_TTL_MS).toBe(60_000);
    expect(env.LOGIN_MAX_ATTEMPTS).toBe(5);
    expect(env.REQUEST_TIMEOUT_MS).toBe(30_000);
  });
});

describe('assertProductionHardening', () => {
  it('ne fait rien hors production', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'change_me_access_secret_x' })).not.toThrow();
  });

  it('accepte une configuration de production durcie', () => {
    expect(() => validateEnv(prodBase)).not.toThrow();
  });

  it('refuse un secret de production trop court', () => {
    expect(() => validateEnv({ ...prodBase, JWT_ACCESS_SECRET: 'trop-court-1234567' })).toThrow(
      /Durcissement production/,
    );
  });

  it('refuse un secret encore au format du modèle', () => {
    expect(() =>
      validateEnv({ ...prodBase, HASH_PEPPER: 'change_me_hash_pepper_min_16_chars_long_enough' }),
    ).toThrow(/valeur par défaut/);
  });

  it('refuse deux secrets JWT identiques', () => {
    const shared = 'x'.repeat(40) + '-SHARED';
    expect(() =>
      validateEnv({ ...prodBase, JWT_ACCESS_SECRET: shared, JWT_REFRESH_SECRET: shared }),
    ).toThrow(/distincts/);
  });

  it('refuse une origine CORS en clair ou localhost en production', () => {
    expect(() => validateEnv({ ...prodBase, CORS_ORIGINS: 'http://monbail.ci' })).toThrow(/HTTPS/);
    expect(() => validateEnv({ ...prodBase, CORS_ORIGINS: 'https://localhost:3000' })).toThrow(
      /localhost/,
    );
  });

  it('refuse le mot de passe PostgreSQL de développement', () => {
    expect(() =>
      validateEnv({
        ...prodBase,
        DATABASE_URL: 'postgresql://monbail:monbail_dev_password@db:5432/monbail',
      }),
    ).toThrow(/développement/);
  });

  it('refuse un PAYMENT_WEBHOOK_SECRET encore au format du modèle', () => {
    expect(() =>
      validateEnv({ ...prodBase, PAYMENT_WEBHOOK_SECRET: 'change_me_payment_webhook_secret_xxxxx' }),
    ).toThrow(/valeur par défaut/);
  });

  it('refuse le simulateur de paiement en production', () => {
    expect(() => validateEnv({ ...prodBase, PAYMENT_PROVIDER: 'simulator' })).toThrow(
      /simulator interdit/,
    );
  });

  it('refuse cinetpay sans clés', () => {
    expect(() => validateEnv({ ...prodBase, CINETPAY_API_KEY: '' })).toThrow(/CINETPAY_API_KEY/);
  });

  it('refuse cinetpay sans mot de passe Transfer (versements sortants impossibles)', () => {
    expect(() => validateEnv({ ...prodBase, CINETPAY_TRANSFER_PASSWORD: '' })).toThrow(
      /CINETPAY_TRANSFER_PASSWORD/,
    );
  });

  it('refuse une API_PUBLIC_URL non HTTPS / localhost', () => {
    expect(() => validateEnv({ ...prodBase, API_PUBLIC_URL: 'http://api.monbail.ci' })).toThrow(
      /API_PUBLIC_URL/,
    );
  });

  it('refuse le fournisseur SMS « console » en production', () => {
    expect(() => validateEnv({ ...prodBase, SMS_PROVIDER: 'console' })).toThrow(/SMS_PROVIDER=console/);
  });

  it('refuse orange sans identifiants', () => {
    expect(() => validateEnv({ ...prodBase, ORANGE_SMS_CLIENT_ID: '' })).toThrow(
      /ORANGE_SMS_CLIENT_ID/,
    );
  });

  it('refuse twilio sans identifiants', () => {
    expect(() =>
      validateEnv({
        ...prodBase,
        SMS_PROVIDER: 'twilio',
        ORANGE_SMS_CLIENT_ID: '',
        ORANGE_SMS_CLIENT_SECRET: '',
        ORANGE_SMS_SENDER: '',
      }),
    ).toThrow(/TWILIO_ACCOUNT_SID/);
  });

  it('refuse MAIL_PROVIDER=smtp sans hôte', () => {
    expect(() => validateEnv({ ...prodBase, MAIL_PROVIDER: 'smtp' })).toThrow(/MAIL_SMTP_HOST/);
  });

  it('refuse une WEB_APP_URL non HTTPS / localhost', () => {
    expect(() => validateEnv({ ...prodBase, WEB_APP_URL: 'http://localhost:3000' })).toThrow(
      /WEB_APP_URL/,
    );
  });

  it('est appelable directement sur un objet Env déjà validé', () => {
    const env = validateEnv(base);
    expect(() => assertProductionHardening(env)).not.toThrow();
  });
});
