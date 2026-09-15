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

  // Documentation OpenAPI (`/api/docs`). Doit être explicitement activée : coupée
  // en production par défaut pour ne pas exposer toute la surface de l'API.
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  // Limitation de débit globale : fenêtre glissante par IP, stockage Redis.
  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
  // Verrouillage anti-bruteforce de `/auth/login` : au-delà de N échecs dans la
  // fenêtre, l'identifiant (téléphone) et l'IP sont bloqués pour la même durée.
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_WINDOW_S: z.coerce.number().int().positive().default(900),
  // Délai maximal de traitement d'une requête (le corps est déjà borné à 100 ko
  // par le parseur par défaut de NestJS).
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),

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
  // Largeur max (px) de la variante "full" de la version publique filigranée.
  LISTING_PHOTO_WIDTH: z.coerce.number().int().positive().default(1600),
  // Largeur (px) de la variante "medium" — aperçus de taille moyenne (fiche annonce).
  LISTING_PHOTO_MEDIUM_WIDTH: z.coerce.number().int().positive().default(900),
  // Largeur (px) de la variante "thumb" — cartes de recherche, vignettes, listes admin.
  LISTING_PHOTO_THUMB_WIDTH: z.coerce.number().int().positive().default(480),
  // Traitements de filigranage en parallèle dans le worker.
  PHOTO_WORKER_CONCURRENCY: z.coerce.number().int().positive().default(3),

  // Vidéo de visite (facultative, une par annonce). Taille max de l'upload
  // d'origine (Mo) — bien plus élevée que UPLOAD_MAX_MB (photos/pièces).
  UPLOAD_VIDEO_MAX_MB: z.coerce.number().int().positive().default(200),
  // Largeur max (px) de la version publique filigranée (jamais agrandie).
  LISTING_VIDEO_WIDTH: z.coerce.number().int().positive().default(1280),
  // Traitements vidéo (ré-encodage ffmpeg) en parallèle — coûteux en CPU,
  // volontairement bas.
  VIDEO_WORKER_CONCURRENCY: z.coerce.number().int().positive().default(1),

  PAYMENT_PROVIDER: z.enum(['simulator', 'cinetpay', 'bizao']).default('simulator'),
  PAYMENT_CURRENCY: z.string().default('XOF'),
  PAYMENT_SIMULATOR_DELAY_MS: z.coerce.number().int().nonnegative().default(4000),

  // URL publique de l'API (racine, sans le préfixe) — sert à construire le
  // `notify_url` transmis au PSP. Doit être joignable depuis l'extérieur.
  API_PUBLIC_URL: z.string().url().default('http://localhost:3001'),
  // Où le PSP renvoie le payeur après la page de paiement (front web).
  PAYMENT_RETURN_URL: z.string().url().default('http://localhost:3000/compte/sequestres'),

  // CinetPay (PAYMENT_PROVIDER=cinetpay). Vides = adaptateur inerte : `initiate`
  // lève une erreur explicite si on tente de s'en servir sans les renseigner.
  CINETPAY_BASE_URL: z.string().url().default('https://api-checkout.cinetpay.com'),
  CINETPAY_API_KEY: z.string().default(''),
  CINETPAY_SITE_ID: z.string().default(''),
  CINETPAY_SECRET_KEY: z.string().default(''),
  // API *Transfer* de CinetPay (versements sortants : libérations + remboursements).
  // Hôte distinct de l'API d'encaissement. `CINETPAY_TRANSFER_PASSWORD` est le mot
  // de passe du compte marchand exigé par `POST /v1/auth/login`.
  CINETPAY_TRANSFER_BASE_URL: z.string().url().default('https://client.cinetpay.com'),
  CINETPAY_TRANSFER_PASSWORD: z.string().default(''),
  // Balayage périodique qui exécute puis pointe les versements sortants CinetPay
  // (contact + envoi + `check/money` faisant foi). Désactivable en test.
  CINETPAY_TRANSFER_SWEEP_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  // Nombre de tentatives d'envoi CinetPay avant de geler le versement en ECHOUE
  // (file de régularisation admin).
  CINETPAY_TRANSFER_MAX_ATTEMPTS: z.coerce.number().int().positive().default(4),
  ESCROW_SETTLEMENT_DELAY_S: z.coerce.number().int().nonnegative().default(30),
  ESCROW_RETRACTATION_HOURS: z.coerce.number().int().positive().default(24),

  CONTACT_UNLOCK_FEE: z.coerce.number().int().nonnegative().default(500),
  ESCROW_COMMISSION_RATE: z.coerce.number().min(0).max(1).default(0.05),
  ESCROW_SERVICE_FEE: z.coerce.number().int().nonnegative().default(2000),
  GUARANTEE_FUND_RATE: z.coerce.number().min(0).max(1).default(0.15),

  // Séquestre de vente (flux distinct) : arrhes et commission en fraction du prix
  // affiché, montants libres (pas de plafond loi 2019-576).
  SALE_ARRHES_RATE: z.coerce.number().min(0).max(1).default(0.1),
  SALE_ESCROW_COMMISSION_RATE: z.coerce.number().min(0).max(1).default(0.01),
  SALE_SERVICE_FEE: z.coerce.number().int().nonnegative().default(50_000),

  // Location-vente / bail avec option d'achat (M24) — séquestre dédié. Pas de
  // commission à l'ouverture (avance libérée intégralement) : une seule
  // commission, prélevée mensuellement sur chaque échéance.
  LOCATION_VENTE_COMMISSION_RATE: z.coerce.number().min(0).max(1).default(0.05),
  LOCATION_VENTE_SERVICE_FEE: z.coerce.number().int().nonnegative().default(2000),

  // Location meublée courte durée (M15) — séquestre dédié, sans caution.
  // Commission plus élevée que la location longue (rotation, ménage, support).
  SHORT_STAY_COMMISSION_RATE: z.coerce.number().min(0).max(1).default(0.08),
  SHORT_STAY_SERVICE_FEE: z.coerce.number().int().nonnegative().default(1500),
  // Délai (heures) après l'arrivée confirmée avant libération des fonds à l'hôte.
  SHORT_STAY_RELEASE_DELAY_HOURS: z.coerce.number().int().positive().default(24),
  // Délai (heures) laissé au voyageur pour payer après acceptation de sa demande.
  RESERVATION_PAYMENT_TTL_HOURS: z.coerce.number().int().positive().default(48),

  // Webhooks des prestataires de paiement : secret HMAC partagé + fenêtre de
  // fraîcheur (anti-rejeu). Le secret doit être fort et propre à chaque PSP en prod.
  PAYMENT_WEBHOOK_SECRET: z.string().min(16),
  PAYMENT_WEBHOOK_TOLERANCE_S: z.coerce.number().int().positive().default(300),
  // Contrôle d'intégrité quotidien du grand livre (Σ débit = Σ crédit par transaction).
  LEDGER_INTEGRITY_CRON_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  // Messagerie temps réel (M7). L'adapter Redis permet la diffusion des messages
  // entre plusieurs instances de l'API ; désactivable en mono-instance / test.
  CHAT_REDIS_ADAPTER_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  CHAT_HISTORY_PAGE_SIZE: z.coerce.number().int().positive().max(100).default(30),
  // Score de gravité `analyserMessageChat` au-delà duquel un signalement
  // anti-fraude est ouvert et les admins notifiés.
  CHAT_FRAUD_SEVERITY_THRESHOLD: z.coerce.number().int().min(1).max(5).default(3),

  // Support & confiance (M8).
  SUPPORT_WHATSAPP_NUMBER: z.string().default('+2250700000000'),
  SUPPORT_PHONE_NUMBER: z.string().default('+2250700000000'),
  SUPPORT_EMAIL: z.string().default('support@monbail.ci'),
  // Recalcul périodique du monbail Score (cron nuit). Désactivable en test.
  SCORE_RECOMPUTE_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  // Monétisation (M9) — valeurs initiales du barème `PricingConfig` (ensuite
  // éditable par un admin sans redéploiement). Prix en FCFA.
  BOOST_REMONTEE_7J_PRICE: z.coerce.number().int().nonnegative().default(2000),
  BOOST_MISE_EN_AVANT_14J_PRICE: z.coerce.number().int().nonnegative().default(6000),
  BOOST_URGENT_30J_PRICE: z.coerce.number().int().nonnegative().default(12000),
  SALE_PACK_PRICE: z.coerce.number().int().nonnegative().default(75000),
  // Taux de TVA sur les reçus. 0 tant que monbail n'est pas assujetti.
  TVA_RATE: z.coerce.number().min(0).max(1).default(0),

  // ── Envois sortants (SMS / e-mail) ─────────────────────────────────────────
  // `console` = mode dev : rien n'est envoyé, le message est journalisé et
  // déposé dans Redis pour l'outillage de test. Interdit en production.
  SMS_PROVIDER: z.enum(['console', 'twilio', 'orange']).default('console'),
  MAIL_PROVIDER: z.enum(['console', 'smtp']).default('console'),
  MAIL_FROM: z.string().default('monbail <no-reply@monbail.ci>'),
  MAIL_SMTP_HOST: z.string().default(''),
  MAIL_SMTP_PORT: z.coerce.number().int().positive().default(587),
  MAIL_SMTP_USER: z.string().default(''),
  MAIL_SMTP_PASSWORD: z.string().default(''),
  MAIL_SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  // Twilio (SMS_PROVIDER=twilio) — vides = adaptateur inerte.
  TWILIO_ACCOUNT_SID: z.string().default(''),
  TWILIO_AUTH_TOKEN: z.string().default(''),
  TWILIO_FROM: z.string().default(''),
  // Orange SMS API (SMS_PROVIDER=orange) — vides = adaptateur inerte.
  ORANGE_SMS_BASE_URL: z.string().url().default('https://api.orange.com'),
  ORANGE_SMS_CLIENT_ID: z.string().default(''),
  ORANGE_SMS_CLIENT_SECRET: z.string().default(''),
  ORANGE_SMS_SENDER: z.string().default(''),

  // URL publique du front web — sert à construire le lien de réinitialisation de
  // mot de passe envoyé par e-mail. HTTPS public obligatoire en production.
  WEB_APP_URL: z.string().url().default('http://localhost:3000'),
  // Réinitialisation de mot de passe (« mot de passe oublié »).
  PASSWORD_RESET_OTP_TTL_S: z.coerce.number().int().positive().default(600),
  PASSWORD_RESET_LINK_TTL_S: z.coerce.number().int().positive().default(1800),
  PASSWORD_RESET_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  PASSWORD_RESET_REQUESTS_PER_HOUR: z.coerce.number().int().positive().default(5),

  // Résolution des liens Google Maps raccourcis (`maps.app.goo.gl`) au dépôt
  // d'annonce : l'API suit la redirection côté serveur pour en extraire les
  // coordonnées (garde SSRF : hôtes Google uniquement). Désactivable.
  GEO_LINK_RESOLUTION_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  FRAUD_REVIEW_THRESHOLD: z.coerce.number().int().default(70),
  BAROMETER_MIN_SAMPLE: z.coerce.number().int().positive().default(5),
  // Suggestion déterministe de loyer / prix au dépôt d'annonce (M10). Désactivable.
  PRICE_SUGGESTION_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  // Recalcul quotidien de l'agrégat du baromètre (cron à 3 h). Désactivable en test.
  BAROMETER_REFRESH_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  // Place de marché de services (M11) — dépôt de demandes de déménagement / ménage.
  SERVICE_MARKETPLACE_ENABLED: z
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

/** Valeurs livrées dans `.env.example` — interdites en production. */
const DEV_PLACEHOLDERS = [
  'change_me_access_secret',
  'change_me_refresh_secret',
  'change_me_hash_pepper_min_16_chars',
  'change_me_payment_webhook_secret',
  'monbail_dev_password',
];

/**
 * Contrôles supplémentaires appliqués uniquement quand `NODE_ENV=production` :
 * refuse de démarrer si les secrets sont faibles, identiques, ou encore ceux du
 * modèle de développement. En dev/test, on laisse passer pour ne pas gêner.
 */
export function assertProductionHardening(env: Env): void {
  if (env.NODE_ENV !== 'production') return;

  const problems: string[] = [];
  const secrets: Array<[string, string]> = [
    ['JWT_ACCESS_SECRET', env.JWT_ACCESS_SECRET],
    ['JWT_REFRESH_SECRET', env.JWT_REFRESH_SECRET],
    ['HASH_PEPPER', env.HASH_PEPPER],
    ['PAYMENT_WEBHOOK_SECRET', env.PAYMENT_WEBHOOK_SECRET],
  ];
  for (const [name, value] of secrets) {
    if (value.length < 32) problems.push(`${name} doit faire au moins 32 caractères en production`);
    if (/change_me|changeme|^secret|^password|default|example|test/i.test(value)) {
      problems.push(`${name} ressemble à une valeur par défaut`);
    }
  }
  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    problems.push('JWT_ACCESS_SECRET et JWT_REFRESH_SECRET doivent être distincts');
  }
  if (DEV_PLACEHOLDERS.includes(env.S3_SECRET_KEY)) {
    problems.push('S3_SECRET_KEY est encore la valeur de développement');
  }
  if (DEV_PLACEHOLDERS.some((p) => env.DATABASE_URL.includes(p))) {
    problems.push('DATABASE_URL contient le mot de passe PostgreSQL de développement');
  }
  if (env.CORS_ORIGINS.split(',').some((o) => /localhost|127\.0\.0\.1/.test(o))) {
    problems.push('CORS_ORIGINS pointe encore vers localhost');
  }
  if (env.CORS_ORIGINS.split(',').some((o) => o.trim().startsWith('http://'))) {
    problems.push('CORS_ORIGINS doit être en HTTPS en production');
  }
  if (/^http:\/\/|localhost|127\.0\.0\.1/.test(env.API_PUBLIC_URL)) {
    problems.push('API_PUBLIC_URL doit être une URL HTTPS publique (webhook PSP)');
  }
  if (env.PAYMENT_PROVIDER === 'cinetpay') {
    for (const [name, value] of [
      ['CINETPAY_API_KEY', env.CINETPAY_API_KEY],
      ['CINETPAY_SITE_ID', env.CINETPAY_SITE_ID],
      ['CINETPAY_SECRET_KEY', env.CINETPAY_SECRET_KEY],
      // Sans ce mot de passe, l'API Transfer est inutilisable : aucune libération
      // ni aucun remboursement ne pourrait être versé aux bénéficiaires.
      ['CINETPAY_TRANSFER_PASSWORD', env.CINETPAY_TRANSFER_PASSWORD],
    ] as const) {
      if (!value) problems.push(`${name} est requis quand PAYMENT_PROVIDER=cinetpay`);
    }
  }
  if (env.PAYMENT_PROVIDER === 'simulator') {
    problems.push('PAYMENT_PROVIDER=simulator interdit en production (branchez cinetpay)');
  }

  // Envois sortants : la réinitialisation de mot de passe passe par SMS (canal
  // par défaut, le téléphone étant toujours présent). Le fournisseur « console »
  // n'envoie rien — inacceptable en production.
  if (env.SMS_PROVIDER === 'console') {
    problems.push('SMS_PROVIDER=console interdit en production (branchez twilio ou orange)');
  }
  if (env.SMS_PROVIDER === 'twilio') {
    for (const [name, value] of [
      ['TWILIO_ACCOUNT_SID', env.TWILIO_ACCOUNT_SID],
      ['TWILIO_AUTH_TOKEN', env.TWILIO_AUTH_TOKEN],
      ['TWILIO_FROM', env.TWILIO_FROM],
    ] as const) {
      if (!value) problems.push(`${name} est requis quand SMS_PROVIDER=twilio`);
    }
  }
  if (env.SMS_PROVIDER === 'orange') {
    for (const [name, value] of [
      ['ORANGE_SMS_CLIENT_ID', env.ORANGE_SMS_CLIENT_ID],
      ['ORANGE_SMS_CLIENT_SECRET', env.ORANGE_SMS_CLIENT_SECRET],
      ['ORANGE_SMS_SENDER', env.ORANGE_SMS_SENDER],
    ] as const) {
      if (!value) problems.push(`${name} est requis quand SMS_PROVIDER=orange`);
    }
  }
  if (env.MAIL_PROVIDER === 'smtp' && !env.MAIL_SMTP_HOST) {
    problems.push('MAIL_SMTP_HOST est requis quand MAIL_PROVIDER=smtp');
  }
  if (/^http:\/\/|localhost|127\.0\.0\.1/.test(env.WEB_APP_URL)) {
    problems.push('WEB_APP_URL doit être une URL HTTPS publique (lien de réinitialisation)');
  }

  if (problems.length > 0) {
    throw new Error(
      `Durcissement production insuffisant :\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
  }
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(racine)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Configuration d'environnement invalide :\n${details}`);
  }
  assertProductionHardening(parsed.data);
  return parsed.data;
}
