# Sécurité — monbail

> Ce document décrit le modèle de menace, les contrôles en place, la checklist de
> mise en production et la procédure d'incident. Il est tenu à jour à chaque
> jalon qui touche à la sécurité. État : **jalon M12 livré** (application mobile
> Expo). Points sécurité de l'app : l'access token JWT vit **en mémoire vive
> uniquement**, jamais persisté ; le refresh token est rangé dans le **trousseau
> chiffré de l'OS** (`expo-secure-store` → Keychain iOS / Keystore Android),
> jamais dans `AsyncStorage`. Rotation du refresh token (détection de réutilisation
> côté API depuis M1) réappliquée à chaque rafraîchissement. Les clients sans
> cookie (mobile) passent le jeton dans le corps JSON et ne sont **pas** soumis au
> contrôle anti-CSRF — comportement voulu depuis M5. Le handshake WebSocket `/chat`
> reste bloqué tant que le JWT n'est pas vérifié. Aucune route API nouvelle,
> **aucune surface d'attaque supplémentaire**. Nouvel avis transitif `image-size`
> (chaîne d'outils Expo, strictement _build-time_) couvert par
> `security/audit-allowlist.json` (justification datée). Audit global de fin de
> parcours réalisé (voir `docs/CORRECTIONS-A-FAIRE.md`).
> **Post-M12 — paiement Mobile Money réel** : adaptateur **CinetPay**
> (`PAYMENT_PROVIDER=cinetpay`) pour les encaissements. Le contrat
> `PaymentProvider` gagne `parseWebhook` (vérification + normalisation propres au
> PSP) ; CinetPay vérifie l'en-tête `x-token` HMAC **puis** interroge
> `/v2/payment/check` pour le statut faisant foi. Le simulateur reste le défaut
> hors production ; `assertProductionHardening` refuse désormais
> `PAYMENT_PROVIDER=simulator` en prod et exige les clés CinetPay + un
> `API_PUBLIC_URL` HTTPS. Détail § 7.6.
> M11 : place de marché de services — capture d'intérêt sans aucun flux d'argent ;
> dépôt réservé aux usagers non-admin (`NonAdminGuard`, cohérence C1) ; téléphone
> du prestataire révélé seulement après planification ; note interne admin masquée
> côté usager.
> M10 : prix suggéré — endpoint réservé bailleur/gestion/admin, déterministe, non
> bloquant.
> M9 : monétisation — encaissements au grand livre, reçus immuables (§ 10).
> M8 : séparation des pouvoirs, monbail Score, médiation (§ 9). M7 : chat temps
> réel — auth WebSocket, anti-fuite (§ 8). M6 : séquestre + flux d'argent (§ 7).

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

| Catégorie                  | Menace concrète                                                  | Contrôle                                                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **S**poofing               | Vol de session, usurpation                                       | JWT access court + refresh opaque haché à rotation ; refresh en cookie `httpOnly` côté web ; JWT revérifié en base à chaque requête (`isSuspended`)                                |
| **T**ampering              | Falsification de montant, de transition de séquestre, de webhook | Montants recalculés serveur (tolérance 0) ; machine à états serveur + `SELECT … FOR UPDATE` ; `WebhookVerifier` HMAC constant-time + fraîcheur ; grand livre append-only équilibré |
| **R**epudiation            | « Je n'ai pas fait cette action »                                | `AuditService` — journal immuable des actions sensibles (auth, KYC, agrément, séquestre) ; `requestId` sur chaque erreur                                                           |
| **I**nfo. disclosure       | Fuite de CNI, de numéros, de traces internes                     | Stockage objet privé + URL signées courtes ; schéma `analytics` sans PII ; filtre d'exception global (aucune stack / message Prisma en réponse) ; Swagger coupé en prod ; chat : masquage numéros/e-mails à l'écriture, émission par destinataire (§ 8) |
| **D**enial of service      | Bruteforce, flood, gros corps de requête                         | `@nestjs/throttler` (Redis) global + strict sur `/auth/*` ; verrou de compte progressif ; corps limité à 100 ko ; timeout de requête 30 s                                          |
| **E**levation of privilege | Locataire → admin, accès ressource d'autrui (IDOR), admin qui s'auto-arbitre | `RolesGuard` global ; `KycVerifiedGuard` ; `assertOwnedKey` sur le stockage ; contrôles de propriété par ressource ; `NonAdminGuard` — l'admin ne peut pas être partie à une transaction (§ 9.1) |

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
- **Réinitialisation de mot de passe** (« mot de passe oublié ») — voir § 12.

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
- Seule la version **filigranée** des photos d'annonce est publiée (`public/`),
  en **trois variantes de taille** (thumb/medium/full, jalon C5) — l'original
  privé reste la seule source ; aucune métadonnée EXIF/GPS n'est propagée aux
  variantes publiques (`sharp` ne les recopie pas).
- Vidéo de visite (facultative, une par annonce, jalon M23) : même logique —
  original déposé dans un préfixe privé distinct (`annonces-video/`), seule la
  version ré-encodée (H.264/AAC, `ffmpeg-static`/`ffprobe-static`, binaires
  statiques) et filigranée sur toute la durée (même motif diagonal que les
  photos) est publiée, avec une vignette filigranée pour l'attribut `poster`.
  Durée plafonnée (`LISTING_VIDEO_MAX_DURATION_SECONDS`), taille d'upload
  distincte (`UPLOAD_VIDEO_MAX_MB`). L'admin voit la vidéo **originale** (avant
  filigranage) en revue de modération, comme pour les photos.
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

### Flux d'argent (M6 — voir § 7 pour le détail)

- `WebhookVerifier` : HMAC-SHA256 sur le **corps brut**, comparaison **à temps
  constant**, fenêtre de fraîcheur (anti-rejeu).
- `IdempotencyService` (Redis) : exécution **unique par clé** d'une opération
  sensible ; verrou court `SET NX`, résultat mémorisé et rejoué, 409 si course.
- Grand livre `LedgerEntry` append-only en partie double, équilibre vérifié avant
  écriture et par un contrôle d'intégrité.
- Machine à états de séquestre (location + vente) : transitions serveur seules,
  chacune sous `SELECT … FOR UPDATE`.
- Montants recalculés serveur ; le webhook qui annonce un montant divergent met la
  transaction en revue sans la faire avancer.
- Route `/webhooks/paiement/:provider` publique : authentifiée uniquement par la
  signature HMAC (ni JWT ni CSRF).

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
- [ ] Paiement : `PAYMENT_PROVIDER=cinetpay` (le simulateur est refusé au boot en
      prod) ; `CINETPAY_API_KEY` / `SITE_ID` / `SECRET_KEY` renseignés ;
      `API_PUBLIC_URL` en HTTPS public (compose le `notify_url` CinetPay) ;
      `PAYMENT_WEBHOOK_SECRET` fort ; `PAYMENT_RETURN_URL` = page de suivi du front.
- [ ] Versements sortants CinetPay (API Transfer) : `CINETPAY_TRANSFER_PASSWORD`
      renseigné, `CINETPAY_TRANSFER_SWEEP_ENABLED=true`, solde du compte Transfer
      approvisionné ; endpoints confirmés en bac à sable avant les libérations en
      volume.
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

## 7. Flux d'argent sécurisé (livré en M6)

Les primitives (`WebhookVerifier`, `IdempotencyService`) ont été livrées en M5.
M6 a ajouté le module `payments/` (séquestre location + vente, grand livre,
prestataire simulé).

### 7.1 Grand livre `LedgerEntry` (append-only, double entrée)

- Colonnes : `id`, `escrowId` / `saleEscrowId`, `account` (enum : `PSP`,
  `SEQUESTRE`, `LOCATAIRE`, `BAILLEUR`, `ACHETEUR`, `VENDEUR`,
  `COMMISSION_MONBAIL`, `FONDS_GARANTIE`), `direction` (`DEBIT` / `CREDIT`),
  `amountXof` (`Int`, jamais de flottant), `currency`, `reference`,
  `idempotencyKey` (clé du lot), `metadata`, `createdAt`.
- **Aucun `UPDATE`, aucun `DELETE`** (`LedgerService` n'expose que `postEntries`).
  Une correction = une écriture inverse.
- `assertLivreEquilibre` (dans `@monbail/domain`) refuse tout lot dont Σ DEBIT ≠
  Σ CREDIT, tout montant ≤ 0 ou fractionnaire, tout lot < 2 écritures — **avant**
  insertion, dans la transaction qui porte la transition.
- Invariant vérifié par `GET /admin/escrow/integrite` et un cron quotidien : pour
  toute transaction, `Σ DEBIT = Σ CREDIT` ; tout écart ⇒ anomalie à geler.

### 7.2 Événements PSP `PaymentEvent`

- `providerEventId` **unique** (déduplication persistante), `provider`,
  `eventType`, `rawPayload`, `signatureValid`, `receivedAt`, `processedAt`,
  `outcome` (`APPLIQUE` / `IGNORE_DOUBLON` / `SIGNATURE_INVALIDE` /
  `SANS_CORRESPONDANCE` / `MONTANT_INCOHERENT` / …).
- `PaymentWebhookService.ingest` impose l'ordre : (1) signature HMAC-SHA256 sur le
  **corps brut** + fraîcheur (`PAYMENT_WEBHOOK_TOLERANCE_S`, anti-rejeu) ; (2)
  déduplication sur `providerEventId` ; (3) exécution unique (`IdempotencyService`)
  du traitement ; (4) journalisation systématique. Aucune transition avant (1).
- Un événement à signature invalide est tracé sous une clé distincte
  (`rejet:<id>:<ts>`) pour ne pas « réserver » l'identifiant d'un événement
  légitime.

### 7.3 Machine à états transactionnelle

- Location : `ESCROW_TRANSITIONS` ; vente : `SALE_ESCROW_TRANSITIONS` (flux
  distinct) — les deux dans `@monbail/domain`.
- Toute transition s'exécute dans `prisma.$transaction` avec
  `SELECT … FOR UPDATE` sur la ligne séquestre (`lockRow`) : pas de
  double-libération / double-remboursement sous course.
- Transitions déclenchées **uniquement** côté serveur : webhook vérifié, cron de
  règlement (`escrow-settlement`), décision admin (arbitrage, acte notarié),
  action d'une partie authentifiée (confirmation d'entrée). Jamais par un champ
  du corps client.

### 7.4 Intégrité des montants

- Le montant d'un paiement est **recalculé serveur** depuis l'annonce + les frais
  (`ESCROW_COMMISSION_RATE`, `ESCROW_SERVICE_FEE`, `GUARANTEE_FUND_RATE`,
  `SALE_ARRHES_RATE`, `SALE_ESCROW_COMMISSION_RATE`, `SALE_SERVICE_FEE`).
- Le montant rapporté par le webhook doit correspondre **exactement** (tolérance 0) ; sinon `outcome=MONTANT_INCOHERENT`, le séquestre n'avance pas, alerte +
  audit.
- Autorisations : seul le **payeur** initie le dépôt ; la **libération** est
  système / admin ; le **remboursement** ne va qu'au payeur d'origine (opérateur
  - numéro repris du `Payment` de dépôt confirmé).
- Le **fonds de garantie** est prélevé sur la commission monbail, il n'alourdit
  pas le dépôt du locataire / de l'acheteur.

### 7.5 Vente (flux distinct)

Le séquestre de **vente** (arrhes + acte notarié) n'est pas une variante de la
location : montants **libres** (pas de plafond loi 2019-576), jalons liés à
l'intervention du notaire (compromis, acte constaté par un administrateur), pas
de caution récurrente. Modèles, service (`SaleEscrowService`), machine à états et
écrans dédiés.

### 7.6 Prestataires de paiement

Le contrat `PaymentProvider` a **deux** méthodes : `initiate` (démarre un
paiement) et `parseWebhook` (vérifie la signature du PSP **et** normalise la
charge au format interne `PaymentWebhookInput`). Le PSP possède donc sa propre
authentification ; `PaymentWebhookService` garde le reste, identique pour tous :
déduplication persistante (`PaymentEvent.providerEventId`), exécution unique
(`IdempotencyService`), routage métier, journalisation. Un webhook reçu pour un
PSP qui n'est pas `PAYMENT_PROVIDER` → 404 (on ne sait pas le vérifier).

**`simulator`** (défaut hors production) — `SimulatorProvider` +
`SimulatorSweepService` : après `PAYMENT_SIMULATOR_DELAY_MS`, émet vers l'API un
**vrai webhook signé** (`HMAC-SHA256("<ts>.<corps>")`, `PAYMENT_WEBHOOK_SECRET`).
Convention de test : numéro payeur finissant par `0000` → échec.

**`cinetpay`** (`CinetPayProvider`) — encaissements Mobile Money réels (Orange,
MTN, Moov, Wave via l'agrégateur). `initiate` → `POST /v2/payment` → **URL de
page hébergée** renvoyée au client (`redirectUrl`, propagée par `fund` /
`fundArrhes` jusqu'au web et au mobile). `parseWebhook` : (1) vérifie l'en-tête
`x-token` (HMAC-SHA256, concaténation ordonnée des champs, clé secrète,
comparaison constante), (2) interroge **`POST /v2/payment/check`** pour le statut
**faisant foi** (jamais le seul webhook), (3) normalise ; les statuts non
terminaux sont tracés sans transition. Montants XOF arrondis au multiple de 5
requis par CinetPay (écart ≤ 4 FCFA capté par le contrôle d'intégrité § 7.4).
**Versements sortants** (libération / remboursement) : via l'API _Transfer_ de
CinetPay (`CinetPayTransferClient`), exécutés de façon asynchrone par
`CinetPayTransferSweepService` — `initiate({ payout: true })` n'attribue que la
référence, la transition d'état et le grand livre priment. Le sweep enregistre le
bénéficiaire, déclenche le virement (idempotent sur `client_transaction_id`) puis
lit **`POST /v1/transfer/check/money`** pour le statut **faisant foi** (jamais un
webhook Transfer). Un statut `payment.failed` route vers `onPayoutFailed` (le
`Payment` passe `ECHOUE`, sans toucher au grand livre ni à l'état du séquestre) ;
au-delà de `CINETPAY_TRANSFER_MAX_ATTEMPTS` envois infructueux, le versement est
gelé et régularisable par un admin (`/admin/escrow/versements` →
`.../relancer`, numéro / opérateur corrigeables). Endpoints / champs de l'API
Transfer suivis d'après la doc publique CinetPay, à confirmer en bac à sable.
**Bénéficiaire sans compte Mobile Money** (M22) : le `Payment` de versement est
tout de même créé, directement en `ECHOUE` avec un motif explicite, et rejoint la
même file de régularisation — aucun virement dû n'est invisible. `relancerVersement`
exige alors la saisie de l'opérateur **et** du numéro avant de repasser le
versement en attente.

Garde-fous `assertProductionHardening` en production : `PAYMENT_WEBHOOK_SECRET`
≥ 32 car. et non par défaut ; **`PAYMENT_PROVIDER=simulator` interdit** ;
`cinetpay` exige `CINETPAY_API_KEY` / `SITE_ID` / `SECRET_KEY` /
`CINETPAY_TRANSFER_PASSWORD` ; `API_PUBLIC_URL` doit être une URL HTTPS publique
(elle compose le `notify_url` envoyé au PSP).

---

## 8. Messagerie temps réel (livré en M7)

Module `chat/` : une conversation par annonce entre le locataire et le bailleur,
diffusion Socket.IO (namespace `/chat`), adapter Redis pour le multi-instances.

### 8.1 Authentification WebSocket

L'access token JWT est présenté au **handshake** (`handshake.auth.token` ou
en-tête `Authorization`). Un **middleware de namespace** le vérifie et **bloque la
poignée de main** jusqu'à validation : un socket au jeton absent / invalide /
expiré / d'un compte suspendu est refusé avant de pouvoir émettre le moindre
message. L'identité validée est rangée dans `socket.data.user` ; la garde
`WsAuthGuard` protège en plus chaque handler `@SubscribeMessage`.

Le cookie de session (`mb_rt`, `httpOnly`) n'est **pas** utilisé : illisible en
JS, et absent des clients mobiles. Les gardes HTTP globales (`JwtAuthGuard`,
`RolesGuard`, `KycVerifiedGuard`, `ProxyThrottlerGuard`) détectent le contexte
non-HTTP (`context.getType() !== 'http'`) et se retirent.

### 8.2 Anti-fuite de coordonnées

Le REST est la **seule voie d'écriture** (le WebSocket ne fait que diffuser).
Chaque message envoyé passe par `analyserMessageChat` (`@monbail/domain`) :

- `Message.body` conserve le **texte original** (modération, preuve en cas de
  litige) ;
- `Message.bodyMasked` est la version servie : numéros de téléphone (y compris
  écrits en toutes lettres, « zéro sept… ») et adresses e-mail (y compris
  obfusquées) remplacés par un marqueur ;
- l'expéditeur revoit **son** texte en clair ; toute autre personne reçoit la
  version masquée. L'émission temps réel se fait **par destinataire** (room
  `user:<id>`) et jamais à la ronde, pour qu'une version non destinée ne fuite
  pas via la room de conversation.

### 8.3 Signalement anti-fraude

`analyserMessageChat` renvoie un score de gravité 0–5. Au-delà de
`CHAT_FRAUD_SEVERITY_THRESHOLD` (défaut 3) : `analytics.fraud_signal`
(`pattern=CHAT_FUITE_COORDONNEES:…`, IP pseudonymisée), entrée d'audit
`CHAT_MESSAGE_SUSPECT`, notification `CHAT_ALERTE_FRAUDE` aux administrateurs.
Le score reste prudent (séquence numérique **et** mot-clé, ou e-mail) pour
limiter le bruit, tandis que le masquage, lui, est volontairement large.

### 8.4 Pièces jointes

Finalité d'upload `CHAT_ATTACHMENT` : stockage **privé** (`chat/<userId>/…`),
lecture par URL signée GET uniquement. Le service refuse une clé de pièce jointe
qui n'appartient pas à l'expéditeur. Pas d'OCR des images en M7 (cahier des
charges § 19).

---

## 9. Confiance & support (livré en M8)

### 9.1 Séparation des pouvoirs (correction C1)

Un compte `ADMIN` **modère** les annonces, **valide** les KYC et **arbitre** les
litiges. Il ne doit donc pas pouvoir être partie à une transaction (risque
d'auto-arbitrage : ouvrir un séquestre, déclencher un litige, se le trancher en
sa faveur).

`NonAdminGuard` (`common/guards/non-admin.guard.ts`) renvoie **403** pour un
`ADMIN` sur `POST /escrow`, `/escrow/financer`, `/sequestre-vente`,
`/sequestre-vente/arrhes`, `/chat/conversations`,
`/chat/conversations/:id/messages`, `/listings/:id/boost`,
`/listings/:id/pack-vente`. Un administrateur qui veut aussi utiliser le marché
se crée un compte usager distinct.

### 9.2 Renforcement du masquage anti-fuite (correction C2)

`analyserMessageChat` ne se contentait plus des séquences de 8+ chiffres
consécutifs :

- `normaliserLeet` — `o→0`, `l/I→1`, `s→5`, `b→8`, `g/q→9`, `z→2` uniquement
  quand la lettre touche un chiffre ;
- `masquerTokensObfusques` — masque un token de ≤ 24 caractères qui a une lettre
  **isolée** coincée entre deux chiffres (`05p4j55p`), ou ≥ 8 chiffres, ou 8+
  chiffres après leet — sauf suffixe d'unité pur (`150000f`) ;
- `NUMERO_INTERROMPU` — regex linéaire tolérant une lettre entre chaque chiffre.

Toujours appliqué **à l'écriture** ; la médiation des litiges (§ 9.4) passe par le
même filtre.

### 9.3 monbail Score — réputation déterministe

`packages/domain/src/reputation.ts` : le score = 50 (base) + Σ deltas fixes par
fait, borné [0, 100], avec un plafond de contribution par motif pour qu'aucun
levier ne domine. Aucun apprentissage automatique.

`ScoreEvent` est **append-only** et **idempotent** sur `(userId, factKey)` : un
même fait (une transaction, un litige) ne peut pas être compté deux fois. Les
faits sont écrits au fil de l'eau par les services concernés (KYC, séquestre,
chat) et par un cron nocturne (ancienneté). Le score est **indicatif** : il
n'ouvre ni ne ferme aucun accès.

### 9.4 Médiation adossée au séquestre

`DisputeMessage` : un fil d'échange entre les parties et le médiateur (admin),
adossé au `Dispute` existant. Le premier message fait passer le litige
`OUVERT → INSTRUCTION`. Le fil ne touche **jamais** aux fonds ni à la machine à
états du séquestre — l'arbitrage (`POST /admin/escrow/arbitrer`) reste la seule
voie de règlement, inchangé depuis M6.

### 9.5 Support & transparence

- **Tickets** : `SupportMessage.interne` marque une note d'équipe **invisible de
  l'usager** (filtrée à la source dans `view()`). Les réponses publiques
  déclenchent une notification in-app.
- **Page transparence** (`GET /transparence`, publique) : uniquement des
  **agrégats arrondis** — aucun identifiant, aucun montant individuel. Le montant
  séquestré cumulé est arrondi à la centaine de milliers de FCFA.
- **Centre d'aide** : le corps des articles est du Markdown rendu par un
  convertisseur maison **sans `dangerouslySetInnerHTML`** — pas d'injection
  possible même si un article contenait du HTML.

---

## 10. Monétisation (livré en M9)

### 10.1 Encaissements et grand livre

Un achat de boost ou de pack passe par le **même chemin webhook signé** que le
séquestre : `initiate` → `Payment` `EN_ATTENTE` → webhook PSP vérifié (signature
HMAC sur corps brut, fraîcheur, déduplication, idempotence) → confirmation. La
confirmation écrit une **paire équilibrée au grand livre** (`PSP → COMMISSION_MONBAIL`,
clé d'idempotence `boost-encaisse:<id>` / `pack-encaisse:<id>`). Le contrôle
d'intégrité (`GET /admin/escrow/integrite`) couvre donc aussi ces mouvements.

Le montant est **recalculé serveur** depuis `PricingConfig` — jamais lu dans le
corps de la requête.

### 10.2 Reçus immuables

`Receipt` : numéro **séquentiel** (`sequence` `autoincrement` Postgres,
`REC-<année>-<compteur>`), aucune méthode d'`UPDATE` métier après émission.
`emit` est **idempotent** (`paymentId` unique, ou `(escrowId, type)` pour une
commission) : un même fait ne produit jamais deux reçus. Un reçu n'est visible
que de son bénéficiaire (ou d'un admin).

### 10.3 Barème éditable

`PATCH /admin/tarifs` (rôle `ADMIN`) écrit dans le singleton `PricingConfig` et
trace `updatedById`. Les taux sont bornés (`0 ≤ commission ≤ 1`,
`0 ≤ tvaRate ≤ 1`) côté schéma Zod. Changer le barème n'affecte que les
transactions **futures**.

## 11. Envois sortants — SMS & e-mail

Un module `messaging/` isole les canaux sortants derrière deux interfaces,
`SmsProvider` et `MailProvider`. Le fournisseur concret est choisi au démarrage
(`SMS_PROVIDER`, `MAIL_PROVIDER`).

- **`console`** (défaut hors production) : n'émet rien, journalise le message et
  le dépose dans Redis (`messaging:last:<canal>:<destinataire>`, TTL 600 s) pour
  l'outillage de test. **Aucune route HTTP ne renvoie jamais ce contenu.**
  `assertProductionHardening` **refuse le boot** si `SMS_PROVIDER=console` en
  production (le SMS est le canal par défaut de la réinitialisation de mot de
  passe).
- **`twilio` / `orange`** (SMS), **`smtp`** (e-mail) : implémentations réelles
  (API REST Twilio, Orange SMS API + OAuth2, nodemailer). **Non validées contre
  un compte prestataire réel** dans l'environnement de développement. Inertes
  tant que leurs identifiants ne sont pas renseignés : `send` lève alors une
  `NotImplementedException` explicite plutôt que d'échouer en silence. Le
  durcissement production exige ces identifiants selon le fournisseur choisi.

## 12. Réinitialisation de mot de passe (« mot de passe oublié »)

Modèle `PasswordResetToken` (migration `20260908090000_m13_reinit_mot_de_passe`).

- **Anti-énumération** : `POST /auth/mot-de-passe/oublie` renvoie toujours `202`
  avec le **même corps**, que le compte existe ou non — aucun code d'erreur, aucun
  délai différenciant. Idem si le canal e-mail est demandé mais qu'aucune adresse
  n'est connue : rien n'est envoyé, sans le dire.
- **Deux canaux** :
  - **SMS + OTP** (défaut, le téléphone étant toujours présent) : code à
    **6 chiffres**, TTL `PASSWORD_RESET_OTP_TTL_S` (600 s), **≤
    `PASSWORD_RESET_MAX_ATTEMPTS` (5) essais** puis le jeton est brûlé. `POST
    /auth/mot-de-passe/otp` échange l'OTP contre un **jeton opaque** de
    réinitialisation à usage unique.
  - **E-mail + lien signé** : jeton opaque (48 octets) placé dans l'URL
    `${WEB_APP_URL}/mot-de-passe-oublie/reinitialiser?token=…`, TTL
    `PASSWORD_RESET_LINK_TTL_S` (1800 s).
- **Secrets hachés** : ni l'OTP ni le jeton du lien ne sont stockés en clair
  (`SHA-256 + HASH_PEPPER`, comparaison à temps constant).
- **Un seul jeton actif** par utilisateur : toute nouvelle demande invalide les
  précédents (`consumedAt`).
- **Plafond horaire par numéro** : `PASSWORD_RESET_REQUESTS_PER_HOUR` (5)
  demandes / heure (compteur Redis), en plus du `@Throttle` par IP (5 / 15 min
  sur `oublie`, 10 / 15 min sur `otp` et `reinitialiser`).
- **Rotation complète après succès** : `POST /auth/mot-de-passe/reinitialiser`
  change le `passwordHash` **et révoque tous les refresh tokens** de
  l'utilisateur (déconnecte une session éventuellement volée). Le nouveau mot de
  passe doit différer de l'ancien. Un compte suspendu ne peut pas réinitialiser.
- **Journal d'audit** : `AUTH_PASSWORD_RESET_REQUESTED` / `_OTP_FAILED` /
  `_COMPLETED` / `_THROTTLED` / `_SEND_FAILED`. Une notification in-app
  (`MOT_DE_PASSE_REINITIALISE`) avertit l'utilisateur du changement.
- L'échec d'envoi (SMS/e-mail) est **journalisé sans être propagé** au client
  (sinon il trahirait l'existence du compte) — d'où l'interdiction du fournisseur
  `console` en production.

## 13. Localisation — résolution des liens Google Maps (livré en Lot C)

Le dépôt d'annonce ne demande plus de latitude / longitude : le bailleur place
un repère sur une carte ou colle un lien Google Maps. `POST /geo/resoudre`
(authentifié, `@Throttle` 20 / min) convertit la saisie en `{lat,lng}`.

- **Lecture directe d'abord** : les coordonnées présentes dans le lien
  (`/@lat,lng`, `!3d…!4d…`, `?q=`, `/place/…`) ou collées en clair sont extraites
  sans aucun appel réseau.
- **Liens raccourcis (`maps.app.goo.gl`, `goo.gl/maps`)** : ils ne portent pas les
  coordonnées et le navigateur ne peut pas lire la cible d'une redirection
  cross-origin. L'API suit la redirection **côté serveur**, sous garde SSRF stricte :
  - schéma **HTTPS** obligatoire à chaque saut ;
  - hôte limité à une **allow-list** (`maps.app.goo.gl`, `goo.gl`, `g.co`, et tout
    `*.google.<tld>`) — toute redirection vers un autre hôte interrompt la
    résolution et est **auditée** (`GEO_LINK_HOST_REFUSE`) ;
  - **5 sauts** maximum, **timeout 5 s** (`AbortSignal.timeout`) ;
  - requête `GET` en `redirect: manual` — aucun corps de réponse n'est interprété,
    seule l'URL finale est reparsée.
- Désactivable par `GEO_LINK_RESOLUTION_ENABLED=false` (seuls les liens portant
  déjà les coordonnées sont alors acceptés).
- La position hors de Côte d'Ivoire n'est pas un rejet : `dansLePays=false` est
  renvoyé et affiché en avertissement.
- Rendu cartographique : **OpenStreetMap / Leaflet** (aucune clé, aucune donnée
  utilisateur transmise à Google au chargement de la carte).

## 14. Séquestre de courte durée — flux financier sans caution (livré en Lot B)

La location meublée courte durée (`TransactionType.COURTE_DUREE`) a son **propre
séquestre** (`ReservationEscrow`), distinct de la location longue et de la vente.
Mêmes invariants de sécurité financière :

- **Tout montant est recalculé serveur** à partir de l'annonce et de la config
  (`SHORT_STAY_COMMISSION_RATE`, `SHORT_STAY_SERVICE_FEE`, `GUARANTEE_FUND_RATE`) —
  jamais lu dans le corps de la requête. Le devis public (`POST /reservations/devis`)
  ne fait que refléter ce calcul.
- **Toute transition d'état** s'exécute dans une transaction avec verrou de la
  ligne séquestre (`SELECT … FOR UPDATE`) : pas de double-libération ni de
  double-remboursement.
- **Grand livre en partie double** : chaque mouvement est une paire d'écritures
  équilibrées ; le contrôle d'intégrité `GET /admin/escrow/integrite` groupe
  désormais aussi par `reservationEscrowId`.
- **Webhook signé obligatoire** : la confirmation d'encaissement (`DEPOT_SEJOUR`)
  et des versements (`LIBERATION_HOTE`, `REMBOURSEMENT`) passe par le même
  pipeline vérifié (signature HMAC, fraîcheur, déduplication, idempotence) que
  les autres séquestres. Le montant du webhook est comparé au montant recalculé ;
  en cas d'écart, le paiement est mis en revue, aucun fonds n'est sécurisé.
- **Pas de caution** : le voyageur ne dépose que le prix du séjour + les frais de
  service. Les fonds sont libérés à l'hôte **24 h après l'arrivée confirmée**
  (`SHORT_STAY_RELEASE_DELAY_HOURS`), sans litige ouvert — jamais avant.
- **Anti-double-réservation** : le créneau du calendrier est bloqué dès
  l'acceptation par l'hôte (pas au paiement), sous verrou de la ligne `Listing`
  pour sérialiser les acceptations concurrentes. Le blocage est levé si la
  demande expire, est refusée ou annulée.
- **Barème d'annulation déterministe** : `politiqueRemboursement` répartit le
  dépôt entre voyageur, hôte et monbail selon la politique choisie par l'hôte et
  le nombre de jours restants ; les frais de service ne sont jamais remboursés ;
  la somme des trois parts est toujours exactement égale au dépôt (test de
  conservation dans `courte-duree.test.ts`).
- **Litige** : ouvrable par l'une des parties depuis `FONDS_SECURISES` ou
  `SEJOUR_EN_COURS` ; seul un administrateur tranche (`POST
  /admin/reservations/arbitrer` : hôte / voyageur / partage), à partir du solde
  réel du séquestre au grand livre.

## 15. Séquestre de location-vente (livré en M24)

La location-vente (`TransactionType.LOCATION_VENTE`, bail avec option d'achat)
a son **propre séquestre** (`LocationVenteTransaction`), distinct des trois
autres flux. Mêmes invariants de sécurité financière (montants recalculés
serveur, transition verrouillée `SELECT … FOR UPDATE`, grand livre en partie
double, webhook signé + déduplication + idempotence), plus des points propres
à ce flux :

- **Disclosure du risque financier** : le crédit-achat accumulé (part de
  chaque mensualité créditée vers le prix d'achat) est **acquis au bailleur**,
  non remboursé, si l'option n'est pas levée à temps ou en cas d'annulation.
  C'est la convention standard du rent-to-own réel, mais elle doit être
  clairement comprise par l'acheteur-locataire avant tout engagement : une
  alerte dédiée figure à la fois dans le formulaire de dépôt d'annonce (visible
  au bailleur qui la propose) et sur la fiche publique de l'annonce (visible à
  tout acheteur potentiel avant d'ouvrir un séquestre).
- **Plafonds loi n°2019-576 appliqués par prudence** : la location-vente
  réutilise à l'identique les colonnes avance/caution d'un bail classique
  pendant sa période d'option, et se voit donc appliquer les mêmes plafonds
  (avance et caution ≤ 2 mois de mensualité) que la location. C'est une
  **décision produit**, pas une certitude juridique déduite du texte de
  loi — aucune qualification définitive du « bail avec option d'achat » au
  sens de cette loi n'a été tranchée avec un juriste à ce stade.
- **Une seule commission**, prélevée mensuellement sur chaque échéance —
  aucun prélèvement à l'entrée (l'avance est libérée **intégralement** au
  bailleur) ni à l'acte notarié, contrairement à la location classique qui
  prélève sur l'avance. Bornage anti-solde-négatif : `partAchatPourcentage`
  plafonné à 70 % côté schéma, et le paiement d'une échéance échoue
  explicitement (jamais de clamp silencieux) si le calcul donnerait un net
  bailleur ≤ 0.
- **Échéancier manuel** (V1) : chaque mensualité est déclenchée par
  l'acheteur-locataire, pas de prélèvement automatique programmé. Un défaut
  de paiement prolongé se traite par annulation admin ou par le
  litige/médiation ci-dessous — aucune pénalité automatique en V1.
- **Grand livre à 4 colonnes de rattachement** : `LedgerEntry` et `Payment`
  portent désormais une 4ᵉ clé étrangère nullable (`locationVenteEscrowId`),
  prise en compte explicitement par le `GROUP BY` du contrôle d'intégrité
  quotidien (`GET /admin/escrow/integrite`) — une colonne manquante au
  `GROUP BY` aurait fait retomber toutes les écritures location-vente dans un
  même groupe « tout-null » commun, masquant une éventuelle anomalie
  individuelle derrière une autre qui la compense (faux négatif silencieux).
- **Médiation généralisée** : `Dispute`/`DisputeMessage`/`MediationService`,
  jusqu'ici propres à la location, ont été généralisés (FK nullable
  multi-flux) pour donner à ce nouveau flux un vrai fil de médiation avec
  masquage anti-fuite des coordonnées — au lieu de dupliquer une 4ᵉ fois le
  motif minimal (sans fil de discussion) de la courte durée.
- **Litige** : ouvrable par l'une des parties depuis `FONDS_SECURISES`,
  `BAIL_ACTIF` ou `OPTION_LEVEE` ; seul un administrateur tranche (`POST
  /admin/escrow/location-vente/arbitrer` : position du bailleur confirmée, ou
  remboursement intégral de ce qui reste détenu à l'acheteur-locataire), à
  partir du solde réel du séquestre au grand livre.
