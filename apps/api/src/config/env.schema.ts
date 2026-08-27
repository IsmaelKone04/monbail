import { z } from 'zod';

/**
 * Validation stricte de l'environnement au démarrage.
 * Toute clé manquante ou mal typée fait échouer le boot (fail-fast) plutôt
 * que de laisser l'API tourner dans un état incohérent.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  TZ: z.string().default('Africa/Abidjan'),

  API_PORT: z.coerce.number().int().positive().default(3001),
  API_GLOBAL_PREFIX: z.string().default('api'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  DATABASE_URL: z.string().url(),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL: z.coerce.number().int().positive().default(2_592_000),

  // Poivre (pepper) commun au hachage pseudonymisant des identifiants techniques
  // (IP, empreinte d'appareil) — jamais réversible, jamais stocké en clair.
  HASH_PEPPER: z.string().min(16),

  // Coût argon2id (paramètres OWASP par défaut, ajustables selon le VPS).
  ARGON2_MEMORY_COST: z.coerce.number().int().positive().default(19_456),
  ARGON2_TIME_COST: z.coerce.number().int().positive().default(2),
  ARGON2_PARALLELISM: z.coerce.number().int().positive().default(1),

  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_PUBLIC_URL: z.string().url().default('http://localhost:9000'),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY: z.string().default('monbail'),
  S3_SECRET_KEY: z.string().default('monbail_dev_password'),
  S3_BUCKET: z.string().default('monbail-media'),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  // Durée de validité (secondes) des URL signées d'upload.
  UPLOAD_URL_TTL: z.coerce.number().int().positive().default(900),
  // Taille maximale (Mo) acceptée pour une pièce justificative.
  UPLOAD_MAX_MB: z.coerce.number().int().positive().default(10),

  // Filigrane apposé sur les photos d'annonces avant diffusion publique.
  WATERMARK_TEXT: z.string().default('monbail.ci — vérifiez avant de payer'),
  // Largeur max (px) de la version publique filigranée.
  LISTING_PHOTO_WIDTH: z.coerce.number().int().positive().default(1600),
  // Traitements de filigranage en parallèle dans le worker.
  PHOTO_WORKER_CONCURRENCY: z.coerce.number().int().positive().default(3),

  PAYMENT_PROVIDER: z.enum(['simulator', 'cinetpay', 'bizao']).default('simulator'),
  PAYMENT_CURRENCY: z.string().default('XOF'),
  PAYMENT_SIMULATOR_DELAY_MS: z.coerce.number().int().nonnegative().default(4000),
  ESCROW_SETTLEMENT_DELAY_S: z.coerce.number().int().nonnegative().default(30),
  ESCROW_RETRACTATION_HOURS: z.coerce.number().int().positive().default(24),

  CONTACT_UNLOCK_FEE: z.coerce.number().int().nonnegative().default(500),
  ESCROW_COMMISSION_RATE: z.coerce.number().min(0).max(1).default(0.05),
  ESCROW_SERVICE_FEE: z.coerce.number().int().nonnegative().default(2000),
  GUARANTEE_FUND_RATE: z.coerce.number().min(0).max(1).default(0.15),

  SMS_PROVIDER: z.enum(['console', 'twilio', 'orange']).default('console'),
  FRAUD_REVIEW_THRESHOLD: z.coerce.number().int().default(70),
  BAROMETER_MIN_SAMPLE: z.coerce.number().int().positive().default(5),
  // Recalcul quotidien de l'agrégat du baromètre (cron à 3 h). Désactivable en test.
  BAROMETER_REFRESH_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  // Alertes des recherches sauvegardées : balayage périodique toutes les 5 min.
  SAVED_SEARCH_ALERTS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(racine)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Configuration d'environnement invalide :\n${details}`);
  }
  return parsed.data;
}
