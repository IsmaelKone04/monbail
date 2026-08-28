# Sécurité — monbail

> Ce document décrit le modèle de menace, les contrôles en place, la checklist de
> mise en production et la procédure d'incident. Il est tenu à jour à chaque
> jalon qui touche à la sécurité. État : **jalon M5 livré** (durcissement).

---

## 1. Ce qu'on protège, contre qui

monbail intermédie de l'argent (avance, caution, prix de vente) entre
particuliers qui ne se connaissent pas. Les deux pires scénarios :

1. **Un escroc détourne des fonds** de la plateforme ou d'un utilisateur.
2. **La plateforme est compromise au lancement** (prise de contrôle de comptes,
   fuite de données personnelles / CNI, indisponibilité).

Acteurs de menace considérés : escroc opportuniste (faux bailleur, fausse
annonce), attaquant automatisé (bruteforce, credential stuffing, scan de
vulnérabilités), utilisateur malveillant authentifié (tentative d'accès aux
ressources d'autrui, manipulation de la machine à états), initié.

## 2. Modèle de menace (STRIDE, résumé)

| Catégorie                  | Menace concrète                                                  | Contrôle                                                                                                                                                                |
| -------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **S**poofing               | Vol de session, usurpation                                       | JWT access court + refresh opaque haché à rotation ; refresh en cookie `httpOnly` côté web ; JWT revérifié en base à chaque requête (`isSuspended`)                     |
| **T**ampering              | Falsification de montant, de transition de séquestre, de webhook | Montants recalculés serveur (M6) ; machine à états serveur + transaction verrouillée (M6) ; `WebhookVerifier` HMAC constant-time                                        |
| **R**epudiation            | « Je n'ai pas fait cette action »                                | `AuditService` — journal immuable des actions sensibles (auth, KYC, agrément, séquestre) ; `requestId` sur chaque erreur                                                |
| **I**nfo. disclosure       | Fuite de CNI, de numéros, de traces internes                     | Stockage objet privé + URL signées courtes ; schéma `analytics` sans PII ; filtre d'exception global (aucune stack / message Prisma en réponse) ; Swagger coupé en prod |
| **D**enial of service      | Bruteforce, flood, gros corps de requête                         | `@nestjs/throttler` (Redis) global + strict sur `/auth/*` ; verrou de compte progressif ; corps limité à 100 ko ; timeout de requête 30 s                               |
| **E**levation of privilege | Locataire → admin, accès ressource d'autrui (IDOR)               | `RolesGuard` global ; `KycVerifiedGuard` ; `assertOwnedKey` sur le stockage ; contrôles de propriété par ressource                                                      |

## 3. Contrôles en place (M0 → M5)

### Authentification & sessions

- Mots de passe : **argon2id**, paramètres OWASP (`ARGON2_*`), poivre commun (`HASH_PEPPER`).
- Access token JWT HS256, 15 min. Refresh token **opaque** (48 octets aléatoires),
  stocké **haché** (SHA-256 + poivre), **usage unique** : rotation à chaque
  rafraîchissement, et un jeton révoqué rejoué ⇒ révocation de **toutes** les
  sessions de l'utilisateur (détection de vol).
- Message de connexion générique (pas d'énumération de compte à la connexion).
- **Verrou anti-bruteforce** (`LoginAttemptService`, Redis) : au-delà de
  `LOGIN_MAX_ATTEMPTS` (5) échecs par **téléphone** _ou_ par **IP** dans
  `LOGIN_LOCK_WINDOW_S` (900 s), toute tentative est refusée (429) — casse le
  balayage d'un compte multi-IP comme le spray multi-comptes mono-IP.
- Côté web : le refresh token vit dans un cookie **`httpOnly` + `Secure` (prod) +
  `SameSite=Strict`**, chemin `/api/auth` — hors de portée d'une injection XSS.
  L'access token ne reste qu'en mémoire, jamais persisté.
- **CSRF** : `SameSite=Strict` est la première barrière ; un contrôle en double
  soumission (`CsrfGuard`, en-tête `X-CSRF-Token` = cookie `mb_csrf`) protège en
  plus `/auth/refresh` et `/auth/logout` quand la requête utilise le cookie. Les
  clients mobile / API (jeton dans le corps, en-tête `Authorization`) ne sont pas
  concernés.

### Limitation de débit

- `ProxyThrottlerGuard` global : `THROTTLE_LIMIT` (120) req / `THROTTLE_TTL_MS`
  (60 s) par IP, comptage dans **Redis** (cohérent en multi-instance).
- Resserré par route : `register` 5/min, `login` 10/min, `refresh` 20/min.
- `trust proxy` posé pour lire l'IP réelle derrière le reverse proxy.
- Santé et documentation exemptées.

### Entrées & sorties

- Double validation : `class-validator` (`ValidationPipe` `whitelist` +
  `forbidNonWhitelisted`) et **zod** (`ZodValidationPipe`) — 400 avec détail par
  champ en français.
- **Filtre d'exception global** (`AllExceptionsFilter`) : toute erreur non
  maîtrisée devient un 500 générique ; erreurs Prisma connues mappées (P2002 →
  409, P2025 → 404) sans fuite de colonne / SQL ; détail complet seulement dans
  les logs, corrélé par `requestId`.
- Corps JSON borné (100 ko, parseur NestJS par défaut), timeout de requête 30 s
  (`REQUEST_TIMEOUT_MS`), `x-powered-by` retiré.
- En-têtes : `helmet` + HSTS (180 j) + `Referrer-Policy: no-referrer`.
- CORS restreint aux origines de `CORS_ORIGINS` (jamais `*`), `credentials: true`.

### Stockage & données personnelles

- Photos, CNI, justificatifs : bucket **privé**, dépôt par URL signée courte
  (`UPLOAD_URL_TTL`), l'API ne transporte jamais le fichier. `assertOwnedKey`
  vérifie que la clé appartient au bon contexte et au bon propriétaire.
- Seule la version **filigranée** des photos d'annonce est publiée (`public/`).
- Schéma **`analytics`** physiquement séparé (multiSchema Prisma), append-only,
  sans PII, identifiants pseudonymisés (SHA-256 + poivre). Voir
  [SOUVERAINETE-DONNEES.md](./SOUVERAINETE-DONNEES.md).
- Logs : rédaction de `authorization`, `cookie`, `set-cookie`, et des champs de
  mot de passe / jeton (`pino` `redact` + `remove`).

### Configuration

- `validateEnv` (zod, fail-fast) au démarrage.
- `assertProductionHardening` : quand `NODE_ENV=production`, **refus de démarrer**
  si un secret fait < 32 caractères, ressemble à une valeur du modèle, si les
  deux secrets JWT sont identiques, si `S3_SECRET_KEY` / `DATABASE_URL` portent
  encore le mot de passe de dev, ou si `CORS_ORIGINS` contient `localhost` / du
  `http://`.
- Swagger (`/api/docs`) conditionné à `SWAGGER_ENABLED` (à `false` en prod).

### Conteneurs

- Images multi-étapes, `node:22-alpine`, `pnpm prune --prod`.
- Processus sous l'utilisateur non privilégié **`node`** (api et web).
- `no-new-privileges` + `cap_drop: ALL` sur api et web (`read_only` du système de
  fichiers : candidat pour une prochaine itération, à valider avec le cache Next).
- `HEALTHCHECK` dans les Dockerfiles ; migrations Prisma via le binaire direct
  (pas de pnpm au runtime) ; `exec node` pour un arrêt propre sur SIGTERM.
- Postgres / Redis / MinIO : ports liés à `127.0.0.1` uniquement.

### Garde-fous du flux d'argent (primitives, M5 — câblage M6)

- `WebhookVerifier` : HMAC-SHA256 sur le **corps brut**, comparaison **à temps
  constant**, fenêtre de fraîcheur optionnelle (anti-rejeu).
- `IdempotencyService` (Redis) : exécution **unique par clé** d'une opération
  sensible (initiation de paiement, traitement de webhook, libération de fonds) ;
  verrou court `SET NX`, résultat mémorisé et rejoué, 409 si exécution concurrente.

### Outillage

- `eslint-plugin-security` dans la config partagée.
- `pnpm security:audit` — `pnpm audit --prod` filtré par
  `security/audit-allowlist.json` (chaque exception datée et justifiée).
- `pnpm security:sast` — Semgrep (`.semgrep.yml` maison + `p/typescript`,
  `p/nodejs`, `p/owasp-top-ten`).
- `pnpm security:secrets` — gitleaks (`.gitleaks.toml`).
- CI `.github/workflows/ci.yml` : qualité + audit + secrets + SAST + build images
  - **Trivy** (échec sur CVE HIGH/CRITICAL corrigeable).
- SonarQube CE en profil optionnel : `docker compose -f docker-compose.security.yml up`.

## 4. Vulnérabilités connues acceptées

`pnpm audit` liste 5 avis `high` **transitifs et non exploitables** dans notre
usage (voir `security/audit-allowlist.json` pour le détail et la date de revue) :
`lodash` (`_.template`, jamais alimenté par une entrée utilisateur via
`@nestjs/config` / `@nestjs/swagger`), `js-yaml` ×2 (CPU quadratique — Swagger
_émet_ du YAML, n'en _parse_ pas, et est coupé en prod), `postcss` ×2 (build-time
Next, CSS interne uniquement). **Remédiation suivie** : migration `@nestjs/*` v11
et suivi de la version de PostCSS d'ici le **2026-11-28**.

## 5. Checklist de mise en production

- [ ] `NODE_ENV=production` — le boot vérifie alors automatiquement les points ci-dessous.
- [ ] `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `HASH_PEPPER` : ≥ 32 caractères,
      distincts, générés (`openssl rand -base64 48`), jamais commités.
- [ ] `POSTGRES_PASSWORD`, `S3_SECRET_KEY`, `MINIO_ROOT_PASSWORD` : régénérés.
- [ ] `CORS_ORIGINS` = domaine(s) web en **HTTPS**, sans `localhost`.
- [ ] `SWAGGER_ENABLED=false`.
- [ ] Reverse proxy en TLS (Caddy / Traefik / nginx), HSTS servi, `X-Forwarded-*`
      propres, seul le proxy expose 80/443.
- [ ] `docker-compose.yml` : retirer les `ports` de postgres / redis / minio ;
      activer `--requirepass` sur Redis (`REDIS_PASSWORD`).
- [ ] Disque VPS chiffré (LUKS) ; sauvegardes chiffrées et testées.
- [ ] `pnpm security` vert ; CI verte sur la branche déployée.
- [ ] Webhooks PSP : secrets renseignés, URL de notification en HTTPS.
- [ ] Rétention et purge des logs configurées (pas de PII, pas de jeton).

## 6. Procédure d'incident (résumé)

1. **Contenir** : `docker compose stop api web` si compromission active ; sinon
   suspendre les comptes concernés (`isSuspended`) et révoquer leurs sessions.
2. **Couper les jetons** : rotation de `JWT_ACCESS_SECRET` (invalide tous les
   access tokens) ; `revokeAllForUser` en masse si besoin.
3. **Geler l'argent** : suspendre les libérations de fonds, activer le contrôle
   de réconciliation renforcé (M6).
4. **Constater** : exporter `audit_log`, les logs applicatifs (par `requestId`),
   les `payment_event` (M6). Ne rien supprimer.
5. **Corriger** puis **rejouer** `pnpm security` + CI avant remise en service.
6. **Notifier** les utilisateurs affectés et l'ARTCI si des données personnelles
   sont concernées (obligations Côte d'Ivoire).
7. **Post-mortem** écrit, ajout d'un test de non-régression.

## 7. Spécification du flux d'argent sécurisé (à implémenter en M6)

Les primitives (`WebhookVerifier`, `IdempotencyService`) sont livrées en M5. M6
ajoute :

### 7.1 Grand livre `ledger_entry` (append-only, double entrée)

- Colonnes : `id`, `transactionId`, `account` (enum : `SEQUESTRE`, `BAILLEUR`,
  `LOCATAIRE`, `COMMISSION_MONBAIL`, `FONDS_GARANTIE`, `PSP`), `direction`
  (`DEBIT` / `CREDIT`), `amountXof` (`Int`, jamais de flottant), `currency`,
  `idempotencyKey` (unique), `createdAt`, `metadata`.
- **Aucun `UPDATE`, aucun `DELETE`.** Une correction = une écriture inverse.
- Invariant : pour toute `transactionId`, `Σ DEBIT = Σ CREDIT`. Vérifié par un
  job quotidien ; tout écart ⇒ alerte + gel de la transaction.

### 7.2 Événements PSP `payment_event`

- `providerEventId` **unique** (déduplication persistante), `provider`,
  `rawPayload`, `signatureValid`, `receivedAt`, `processedAt`, `outcome`.
- Tout webhook : signature vérifiée (`WebhookVerifier`, `toleranceSeconds > 0`)
  **avant** tout traitement ; `providerEventId` déjà vu ⇒ 200 sans effet.

### 7.3 Machine à états transactionnelle

- Réutilise `ESCROW_TRANSITIONS` (déjà dans `@monbail/domain`).
- Toute transition s'exécute dans `prisma.$transaction` avec
  `SELECT ... FOR UPDATE` sur la ligne séquestre (pas de double-libération sous
  course).
- Transitions déclenchées **uniquement** côté serveur (webhook vérifié, cron de
  settlement, décision admin) — jamais par un champ du corps client.

### 7.4 Intégrité des montants

- Le montant d'un paiement est **recalculé serveur** depuis l'annonce + les frais
  (`ESCROW_COMMISSION_RATE`, `ESCROW_SERVICE_FEE`, `CONTACT_UNLOCK_FEE`,
  `GUARANTEE_FUND_RATE`) ; le montant rapporté par le PSP doit correspondre
  exactement (tolérance 0), sinon la transaction part en revue.
- Autorisations : seul le **payeur** initie ; la **libération** est système /
  admin ; le **remboursement** ne va qu'au payeur d'origine.

### 7.5 Vente (flux distinct)

Le séquestre de **vente** (arrhes + acte notarié) n'est pas une variante de la
location : montants libres, jalons liés à l'intervention du notaire, pas de
caution récurrente. Machine à états dédiée en M6.
