# monbail — Rapport d'avancement

Journal daté des décisions structurantes et des jalons. Chaque entrée dit **ce qui a
changé** et **pourquoi**, sans dupliquer `git log`.

---

## 2026-08-27 — Cadrage métier et analyse de risques

**Contexte** : avant tout développement, validation de la logique métier et de
l'architecture fonctionnelle.

**Produit** :

- [docs/ANALYSE-RISQUES.md](./ANALYSE-RISQUES.md) — registre exhaustif :
  - 24 failles terrain (`FT-01` à `FT-24`) : fraudes identité/propriété (faux
    bailleur, faux titres, indivision, photos volées), fraudes transaction (arnaque à
    l'avance, double location, caution non restituée, chargeback MM), fraudes des
    intermédiaires (démarcheur informel, agence fantôme, corruption des vérificateurs),
    réalités numériques (fuite WhatsApp, méfiance du paiement en ligne, alphabétisation
    numérique, connectivité/délestage, faible recours juridique, adressage flou).
  - 12 failles business (`FB-01` à `FB-12`) centrées sur la **désintermédiation**.
  - Une contre-mesure traçable par faille + tableau de traçabilité vers le cahier des
    charges. Toutes adossées à un **Fonds de garantie monbail**.
- [docs/CAHIER-DES-CHARGES.md](./CAHIER-DES-CHARGES.md) v0.1 — logique métier complète,
  trois types de comptes détaillés, machines à états (annonce, séquestre), gestion de
  la caution, chat anti-fuite, 17 fonctionnalités premium, architecture multiplateforme.
- [README.md](../README.md) — créé, avec sections dédiées « Sécurité & lutte contre la
  fraude » et « Modèle économique & anti-contournement ».

**Arbitrages proposés (à valider par Ismaël)** :

1. **Backend = NestJS** (vs Fastify / FastAPI) : WebSocket natif + Redis adapter pour
   le chat, structure adaptée à une machine à états financière auditable, langage
   unique avec le front.
2. **Passage à un monorepo** pnpm/Turborepo (`apps/` + `packages/`) au lieu de la
   structure `/backend` `/frontend` `/docker` initiale.
3. **Ajout d'un client mobile natif React Native (Expo)** au périmètre (demande
   multiplateforme : Web responsive + Mobile natif).
4. **Modèle économique anti-contournement** : frais de déblocage précoce + commission
   séquestre à la source + gestion locative récurrente + monbail Score portable,
   plutôt qu'une commission unique à la mise en relation (structurellement
   contournable).
5. **Caution systématiquement séquestrée par monbail** pendant toute la durée du bail.
6. **Réseau d'agents vérificateurs salariés** (affectation aléatoire, double contrôle),
   avec le coût opérationnel que cela implique.

**Prochaine étape** : validation des arbitrages ci-dessus, puis scaffolding (jalon
M0) — `git init`, structure monorepo, infra Docker (PostgreSQL + Redis + MinIO + API +
Web), schéma Prisma initial, `.env.example`, healthchecks.

**Décision stack backend** : NestJS retenu (proposé, en attente de confirmation
explicite d'Ismaël avant `git init`).

---

## 2026-08-27 — Arbitrages validés + démarrage du scaffolding (M0)

**Décision d'Ismaël** : « je te laisse décider les meilleures options pour le projet,
décide la démarche la plus optimale et efficace puis on y va. » → tous les arbitrages
proposés le 2026-08-27 sont **verrouillés** :

| Sujet | Choix verrouillé |
| --- | --- |
| Backend | NestJS + Prisma + PostgreSQL + Redis + BullMQ |
| Structure | Monorepo pnpm + Turborepo (`apps/*`, `packages/*`) |
| Web | Next.js (App Router) + Tailwind, responsive PWA |
| Mobile | React Native (Expo), additif — livré après le socle web |
| Temps réel | Socket.IO + adapter Redis, auth JWT au handshake |
| Stockage | S3-compatible, MinIO en local |
| Paiement | Interface `PrestatairePaiement` + simulateur Mobile Money fonctionnel |
| Déploiement | VPS unique, `docker-compose` = source de vérité |

**Démarche** : tranches verticales, un commit local par jalon —
M0 Fondations → M1 Auth/KYC → M2 Annonces → M3 Recherche/budget → M4 Baromètre →
M5 Séquestre/paiement → M6 Chat → M7 Durcissement + mobile core + docs finales.
Chaque jalon livre l'API **et** les écrans web correspondants.

**Nouvelle exigence intégrée** (note `question.txt` — Souveraineté IA) :
[docs/SOUVERAINETE-DONNEES.md](./SOUVERAINETE-DONNEES.md) créé. Dès le MVP, un schéma
PostgreSQL `analytics` **physiquement séparé**, append-only, **sans PII** (identifiants
hachés), alimenté de façon asynchrone (BullMQ) hors du chemin critique. 4 tables :
`search_event`, `listing_lifecycle_event`, `transaction_outcome`, `fraud_signal`.
Le pipeline d'entraînement IA (dynamic pricing, matchmaking, anti-fraude prédictif)
ne lira que ce schéma. Modèles ML eux-mêmes = hors périmètre MVP.

**Livré (M0, en cours)** :

- `packages/domain` consolidé en package double format (ESM + CJS via `tsup`) pour être
  consommé sans friction par l'API NestJS (CommonJS), le web et le mobile.
- `apps/api` : squelette NestJS complet qui boote — `main.ts` (helmet, CORS, pipe de
  validation, Swagger sur `/api/docs`, shutdown hooks), `ConfigModule` typé avec
  validation d'environnement **zod fail-fast**, `PrismaModule`, `RedisModule` (ioredis),
  `HealthModule` (`/api/health` vérifie Postgres + Redis, `/api/health/live` pour Docker),
  logs structurés `nestjs-pino`.
- `apps/api/prisma/schema.prisma` : **schéma de données complet** — 25+ modèles couvrant
  comptes/KYC, organisations agréées, annonces + photos + modération + signalements +
  visites de vérification, recherche sauvegardée, déblocage de contact payant, messagerie
  masquée, séquestre (machine à états + journal d'événements append-only), paiements,
  caution, litiges/arbitrage, fonds de garantie, baromètre, journal d'audit,
  notifications ; + schéma `analytics` (4 tables). Seed `prisma/seed.ts` (admin +
  propriétaire + locataire + 3 annonces types + échantillons baromètre).
- `apps/web` : squelette Next.js (App Router, Tailwind avec palette monbail, TanStack
  Query, sortie `standalone`), page d'accueil consommant `@monbail/domain`, route de
  santé.
- `docker/` : Dockerfiles multi-étapes `api` et `web`, `docker/postgres/init.sql`
  (extensions `pg_trgm`/`unaccent` + schéma `analytics`).
- `docker-compose.yml` maître : Postgres 16, Redis 7, MinIO (+ init bucket), API, Web —
  avec **healthchecks** et `depends_on: condition: service_healthy` (l'API ne démarre
  qu'une fois Postgres/Redis prêts ; le web qu'une fois l'API saine).
- `.gitattributes` (normalisation LF), `.dockerignore`.

**M0 clôturé** : migration Prisma initiale générée et appliquée ; `docker compose
up --build` vérifié de bout en bout — les 5 conteneurs (Postgres, Redis, MinIO, API,
Web) démarrent sains, `/api/health` renvoie `postgres: up` + `redis: up`, le web joint
l'API, le seed s'exécute. Commit `e2e7c4a`.

Détails techniques réglés au passage : `packages/domain` en double format ESM/CJS
(tsup) ; `outputFileTracingRoot` Next désactivé hors Docker (les symlinks pnpm du
mode `standalone` échouent sous Windows) ; `HOSTNAME=0.0.0.0` pour que le healthcheck
du conteneur web réponde ; `*.tsbuildinfo` exclu du contexte Docker (une info de build
périmée faisait sauter l'émission des `.js` par `nest build`).

**Prochaine étape** : jalon M1 — authentification (inscription/connexion, JWT access +
refresh, argon2), RBAC (guards par rôle), parcours KYC (dépôt de pièces, revue admin,
preuve Mobile Money), écrans web correspondants.

---

## 2026-08-27 — Jalon M1 : authentification & KYC

**Contexte** : Ismaël confirme vouloir *« une application complète et fonctionnelle à
la fin, pas juste un MVP »*. Chaque parcours du jalon est donc livré de bout en bout
(API + écrans web + tests), sans stub.

**Livré — API**

- **Authentification** : `POST /auth/register` (locataire ou propriétaire uniquement —
  le rôle gestionnaire s'obtient par l'onboarding d'agence), `/auth/login`,
  `/auth/refresh`, `/auth/logout`, `/auth/change-password`, `GET /auth/me`.
  - Mots de passe **argon2id** (paramètres OWASP configurables `ARGON2_*`).
  - **Access token** JWT court (15 min) ; **refresh token** = chaîne opaque aléatoire
    stockée hachée (SHA-256 + poivre `HASH_PEPPER`), **à usage unique avec rotation**.
    La réapparition d'un refresh révoqué coupe toutes les sessions de l'utilisateur
    (détection de vol).
  - Changement de mot de passe → révocation de toutes les sessions.
- **RBAC** : `JwtAuthGuard` global (routes `@Public()` exemptées), `RolesGuard`
  (`@Roles(...)`, ADMIN passe partout), `KycVerifiedGuard` (`@RequireKyc()` — prêt
  pour M2/M5).
- **Stockage objet** : `StorageService` sur S3/MinIO avec **deux clients** — interne
  (serveur→serveur, hostname Docker) et de **signature** (hôte public, car SigV4 signe
  l'en-tête Host). `POST /uploads/sign` renvoie une URL PUT signée ; le navigateur
  téléverse en direct, l'API ne transporte jamais l'octet. Pièces KYC/agence en
  préfixe privé, lues via URL GET signées à durée limitée. Contrôle que la clé
  appartient bien au contexte et au propriétaire.
- **KYC** : `POST /kyc/submit` (≥ CNI recto/verso + selfie + compte Mobile Money
  nominatif ; un compte MM ne peut être rattaché qu'à un utilisateur), passage à
  `EN_COURS`. Revue admin : `GET /kyc/pending`, `GET /kyc/:userId` (URLs de lecture
  signées), `POST /kyc/decisions` → `VERIFIE` (documents validés, compte MM marqué
  vérifié) ou `REJETE` (motif obligatoire) + notification in-app.
- **Onboarding agence** : `POST /organisations/onboarding` (raison sociale, RCCM,
  numéro d'agrément, carte professionnelle, pièces jointes ; unicité RCCM/agrément ;
  l'utilisateur passe `GESTIONNAIRE` et devient `PROPRIETAIRE_ORG`). Décision admin :
  `GET /organisations/pending`,
  `GET /organisations/:id`, `POST /organisations/:id/decisions` → `AGREEE` / `REJETEE`.
- **Journal d'audit** : chaque action sensible (register, login, échec de login,
  soumission/décision KYC, agrément…) tracée dans `AuditLog`, IP pseudonymisée.
- **Validation** : `ZodValidationPipe` — les schémas partagés `@monbail/domain` (zod)
  valident les corps de requête ; erreurs 400 détaillées par champ, en français.

**Livré — Web** (Next.js App Router, TanStack Query)

- `SessionProvider` : access token en mémoire, refresh token en `localStorage`,
  rafraîchissement transparent sur 401, hydratation de session au chargement.
- Écrans : `/inscription`, `/connexion` (avec redirection `?suite=`), `/compte`
  (identité, badges, score, état KYC), `/compte/profil`, `/compte/mot-de-passe`,
  `/compte/verification` (upload des 3 pièces + formulaire Mobile Money, suivi de
  progression, vue lecture seule si dossier en cours/vérifié), `/compte/agence`
  (onboarding ou récapitulatif), `/admin/kyc` et `/admin/agences` (file d'attente,
  ouverture des pièces, validation/rejet motivé). En-tête de site avec état de session
  et badge KYC.

**Arbitrages**

- **Refresh token en `localStorage`** (et non cookie httpOnly) : choix pragmatique
  pour le MVP SPA + futur client mobile qui partagera la même API. À durcir au M7
  (cookies httpOnly + CSRF côté web, *secure storage* côté mobile). L'access token
  reste en mémoire uniquement.
- **`ContentLength` retiré de la signature d'upload** : le navigateur fixe lui-même
  l'en-tête ; le garde-fou de taille reste côté API (refus de signer au-delà de
  `UPLOAD_MAX_MB`).
- **Enums partagés étendus** dans `@monbail/domain` (OrganisationStatus/Role,
  KycDocumentStatus, ATTESTATION_VILLAGEOISE) pour garder la parité avec Prisma et
  typer les réponses d'API côté web.

**Tests** : 31 (domain, dont schémas auth/KYC/upload) + 6 (api, env) au vert.
`docker compose up --build` : 5 conteneurs sains ; parcours inscription → KYC → revue
admin → agrément vérifié de bout en bout (URLs signées MinIO incluses).

**Prochaine étape** : jalon M2 — annonces (CRUD, plafonds légaux, unicité par compteur
CIE/SODECI, upload + filigrane des photos via worker BullMQ, file de modération) et
écrans web de publication / recherche.
