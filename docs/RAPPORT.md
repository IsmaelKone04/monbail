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
l'API, le seed s'exécute. Commit `d4622a1`.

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

---

## 2026-08-27 — Jalon M2 : annonces, rattachement souple, filigrane, modération

**Contexte** : livrer le cœur « offre » de la plateforme — publier un bien, le
retrouver, le modérer — de bout en bout (API + écrans web + tests).

**Décision structurante — l'unicité d'un bien ne peut pas reposer sur le seul
numéro de compteur.** Le cadrage initial faisait de `numeroCompteur` (CIE/SODECI)
la clé anti double-location, obligatoire et unique. Or de nombreux quartiers en
extension du Grand Abidjan (Port-Bouët/Gonzagueville, Songon…) ne sont pas encore
desservis par la CIE ni la SODECI : ces logements n'ont **aucun compteur**. Retour
terrain d'Ismaël (5 ans vécus dans un quartier de Port-Bouët sans eau SODECI).

Nouveau modèle de **rattachement** : une annonce prouve son ancrage physique par
**au moins un** identifiant parmi — compteur CIE, compteur SODECI, référence
foncière (n° lot/îlot, ACD, lettre d'attribution, titre foncier). Si le quartier
n'est pas desservi, le bailleur coche `zoneNonDesservie` : l'annonce est acceptée
sur la base de l'adresse déclarée + la géolocalisation, l'anti-doublon bascule sur
une **règle de proximité GPS** (rayon 60 m, même type de bien → refus), et
l'annonce reste au niveau `NON_VERIFIE` (badge « zone non desservie ») tant qu'une
visite terrain ne l'a pas confirmée. Les identifiants sont normalisés (majuscules,
sans séparateurs) et l'unicité est vérifiée en transaction contre toutes les
annonces non terminées (hors `REJETEE` / `LIBEREE`).

**Livré — API** (NestJS, `@monbail/domain`)

- **CRUD annonce propriétaire** : `POST /listings` (KYC vérifié requis, passe en
  `EN_MODERATION`), `PATCH /listings/:id` (champs éditables, replafonnement légal
  revérifié), `POST /listings/:id/resoumettre`, `POST /listings/:id/retirer`,
  `GET /listings/mine`, `GET /listings/mine/:id`.
- **Plafonds loi n°2019-576** appliqués côté schéma zod **et** revérifiés côté
  service (`verifierAvanceCaution`) : avance ≤ 2 mois, caution ≤ 2 mois.
- **Photos** : upload direct navigateur → MinIO (originaux **privés**), puis
  **filigranage asynchrone** par un worker BullMQ (file `listing-photo-watermark`,
  4 tentatives, back-off exponentiel). Le worker (sharp) redimensionne à 1600 px,
  appose un filigrane diagonal répété, produit un WebP servi publiquement sous
  `public/annonces/`, et calcule un *average hash* 64 bits (détection de photos
  réutilisées, exploité aux jalons suivants). Tourne dans le processus API —
  extractible en conteneur dédié sans changement de code.
- **Recherche publique** : `GET /listings` — filtres commune / quartier / type /
  meublé / pièces / surface, bande de prix budget ± 10 % (`budgetRange`), tri,
  pagination. `GET /listings/:id` — détail public (rattachements exposés en
  catégories, valeurs masquées), émet un événement analytics `VUE`.
- **Signalement communautaire** : `POST /listings/:id/signalements` (motifs :
  bien en litige, photos volées, déjà loué, faux propriétaire, prix abusif,
  coordonnées dans l'annonce…). Au-delà de 3 signalements ouverts, l'annonce est
  **suspendue automatiquement** et les admins notifiés. Alimente
  `analytics.fraud_signal`.
- **Modération admin** : `GET /admin/listings/pending`, `GET /admin/listings/:id`
  (photos originales en URL signée, rattachements en clair, KYC + téléphone du
  propriétaire), `POST /admin/listings/:id/moderation` → `PUBLIER` / `REJETER` /
  `SUSPENDRE`. La publication fixe le `verificationLevel`
  (`DOCUMENTS_VERIFIES` si KYC vérifié et hors zone non desservie, sinon
  `NON_VERIFIE`), crée un `RentSample` (source baromètre) et émet l'événement
  `analytics.listing_lifecycle_event` `PUBLIEE`.
- Journal d'audit sur toutes les actions (création, modif, modération, signalement).

**Livré — Web**

- `/annonces` — recherche filtrée + grille de cartes + pagination + fourchette
  budget ± 10 % affichée en direct.
- `/annonces/[id]` — détail : galerie filigranée, caractéristiques, ventilation
  loyer/avance/caution avec rappel des plafonds légaux, encart vérification &
  rattachements, carte propriétaire (badges/score), avertissements indivision et
  zone non desservie, formulaire de signalement.
- `/compte/annonces` — liste + statuts + actions (modifier / re-soumettre /
  retirer), suivi du filigranage, motif de modération affiché.
- `/compte/annonces/nouvelle` — formulaire complet : localisation + géoloc
  navigateur, plafonds légaux en direct, bascule « quartier non desservi » qui
  masque/impose les identifiants, upload multi-photos (3 à 12).
- `/compte/annonces/[id]/modifier` — édition des champs autorisés.
- `/admin/annonces` — file de modération + revue (photos, rattachements, KYC) +
  publication / rejet / suspension motivés.
- En-tête : lien « Annonces » public, « Mes annonces » pour les bailleurs ; onglet
  « Modération des annonces » dans l'admin.

**Schéma / migration** : migration `20260828100000_m2_annonces` — `Listing`
gagne `adresseDeclaree`, `compteurCie`, `compteurSodeci`, `referenceFonciere`,
`zoneNonDesservie`, `moderationMotif` (et perd `numeroCompteur`) ;
`ListingPhoto` gagne `processedAt` / `processingError`. Index de recherche sur les
identifiants et sur `(latitude, longitude)`.

**Arbitrages**

- **Unicité des identifiants vérifiée applicativement** (transaction + index non
  unique) plutôt que par contrainte partielle PostgreSQL : évite la dérive de
  schéma Prisma (les index partiels ne s'expriment pas en `schema.prisma`). Une
  contrainte `UNIQUE ... WHERE status <> 'REJETEE'` en SQL brut reste un
  durcissement possible au M7.
- **Worker de filigrane in-process** au MVP : suffisant, observable, et le code est
  déjà isolé (`listings/photo/`) pour un déport ultérieur.
- **Annonces du seed sans photo** : le parcours photo réel (upload → filigrane →
  affichage) est prouvé par les tests E2E ; injecter de fausses images binaires
  dans le seed n'apporterait rien.

**Tests** : 44 (domain — dont `listing` : plafonds légaux, exigence d'au moins un
rattachement sauf zone non desservie, normalisation ; `geo` : haversine,
bounding-box) + 10 (api — dont `image.util` : WebP filigrané, redimensionnement,
empreintes distinctes). E2E `docker compose` : 14/14 — recherche, détail, refus
avance illégale, création en modération, refus doublon de compteur (409), refus
doublon géographique en zone non desservie (409), acceptation hors rayon,
filigranage effectif des 3 photos par le worker, publication admin, visibilité
publique, signalement, retrait.

**Prochaine étape** : jalon M3 — recherche & assistant budget (correspondances
exactes / approchantes ± 10 %, règle du tiers du revenu, recherches sauvegardées +
alertes, `analytics.search_event`).

---

## 2026-08-27 — Jalon M3 : assistant budget, recherches sauvegardées, alertes, notifications

**Objet** — Transformer la recherche brute du M2 en un vrai accompagnement du
locataire : séparation exacte/approchante autour du budget, conseil sur la règle
du tiers du revenu et la colocation, recherches sauvegardées avec alertes
automatiques, et un fil de notifications in-app pour rendre tout cela visible.

**Livré — API**

- **Assistant budget** : `GET /recherche/assistant-budget?budget=…` (public).
  Renvoie la fourchette ± 10 %, les **correspondances exactes** (loyer ≤ budget,
  triées meilleur rapport d'abord) et les **approchantes** (budget < loyer ≤ +10 %,
  triées par écart croissant) via `repartirParBudget` du domaine. Filtres
  commune / quartier / type / meublé / pièces réutilisés depuis `ListingsService`.
- **Conseil de solvabilité** : `GET /recherche/soutenabilite?revenuMensuel=…`
  (public). Loyer soutenable seul (règle du tiers, `conseilSolvabilite`), loyer
  médian de la zone calculé sur `RentSample` (≥ 3 relevés, sinon « donnée
  insuffisante »), recommandation de colocation et budget cumulé à 2/3, plus
  quelques annonces d'exemple.
- **Recherches sauvegardées** : `GET/POST/PATCH/DELETE /recherche/sauvegardees`
  (+ `GET /recherche/sauvegardees/:id/resultats` qui renvoie les résultats frais
  et marque les alertes de cette recherche comme vues). Plafond 20 par compte.
- **Alertes** : balayage `@Cron` toutes les 5 min (`SearchService.alertesCron`,
  coupure via `SAVED_SEARCH_ALERTS_ENABLED`). Pour chaque recherche active :
  annonces publiées dans les 7 derniers jours correspondant aux critères,
  dédoublonnées via `SavedSearchHit` (notification une seule fois), puis
  notification `RECHERCHE_ALERTE`. `POST /recherche/alertes/executer`
  (admin) force un passage — utilisé par les tests E2E.
- **Notifications in-app** : `GET /notifications` (fil + compteur non lues),
  `POST /notifications/:id/lu`, `POST /notifications/tout-lu`. Le `NotificationsService`
  centralise `push(userId, template, payload)` (best-effort).
- **Data Lake** : nouvel `AnalyticsService.recordSearchEvent` (module dédié,
  sans PII) — alimente `analytics.search_event` depuis la recherche `/listings`
  **et** l'assistant. `sessionHash` = SHA-256(poivre + jour UTC + IP + user-agent),
  rotation quotidienne, non ré-identifiable ; `heureLocale` = heure d'Abidjan (UTC+0).

**Livré — Web**

- `/assistant-budget` — formulaire budget (obligatoire) + revenu (optionnel) +
  filtres ; carte « Conseil de solvabilité » (message, loyer soutenable seul / à
  deux, médiane de zone, encart colocation) ; sections « Dans votre budget » et
  « Un peu au-dessus (± 10 %) » ; bouton « Sauvegarder cette recherche » (connecté).
- `/compte/recherches` — liste des recherches, badge « n nouveaux », activation /
  désactivation des alertes, suppression, lien vers les résultats.
- `/compte/recherches/[id]` — résultats frais d'une recherche sauvegardée.
- `/notifications` — fil, mise en évidence des non lues, « marquer lu » /
  « tout marquer lu ».
- En-tête : liens « Assistant budget » (public), « Mes recherches » et
  « Notifications » avec pastille de compteur (connecté). Carte « Mes recherches &
  alertes » sur `/compte`, lien depuis l'accueil et depuis `/annonces`.

**Schéma / migration** — `20260829090000_m3_recherche` : `SavedSearch` gagne
`label` et `lastCheckedAt` ; nouveau modèle `SavedSearchHit`
(`@@unique([savedSearchId, listingId])`, `notifiedAt`, `seenAt`) ;
`Notification` gagne `readAt` + index `(userId, readAt)`.

**Arbitrages**

- **Alertes par cron plutôt que par événement de publication** : découplage total
  (pas de dépendance circulaire `Listings ↔ Search`), rattrape aussi les annonces
  redevenues visibles autrement ; la latence (≤ 5 min) est sans conséquence pour
  de la location.
- **Libellés `Commune` / `PropertyType` remontés dans `@monbail/domain`**
  (`labels.ts`) : source unique partagée API (textes de notification) / web ;
  `apps/web/src/lib/labels.ts` les ré-exporte.
- **Médiane de zone sur `RentSample`** (déjà alimenté par la publication d'annonces
  au M2) plutôt qu'un nouveau calcul : le baromètre complet arrive au M4, cet
  usage n'a besoin que d'un ordre de grandeur.
- **Analytics dans un module isolé** (`AnalyticsModule`) sans dépendance : évite
  d'alourdir `ListingsModule` / `SearchModule` et garde le Data Lake étanche.

**Tests** — 56 (domain — dont `budget` : `conseilSolvabilite` colocation/solo/sans
données ; `schemas/search` : bornes budget assistant, coercition query-string,
recherches sauvegardées, résumé de critères) + 11 (api — dont défaut
`SAVED_SEARCH_ALERTS_ENABLED`). E2E `docker compose` (voir plus bas).

**Prochaine étape** : jalon M4 — marché élargi + baromètre.

---

## 2026-08-27 — Jalon M4 : marché élargi (location/vente, terrain, commerce) + baromètre

**Objet** — Le modèle ne gérait que la **location résidentielle**. Ismaël a rappelé
le périmètre réel du marché ivoirien : location **et** vente de terrains/parcelles,
location de logements meublés (jamais l'achat « meublé »), vente/achat/location de
maisons « en tout genre » y compris **cours communes**, location et vente de
**magasins**. M4 étend le catalogue et la nature des transactions, puis livre le
baromètre segmenté en conséquence.

**Arbitrages**

- **Une annonce = une transaction** (`LOCATION` | `VENTE`). Un bien proposé aux deux
  donne deux annonces. La « location-vente » (bail avec option d'achat) est
  explicitement repoussée aux évolutions futures (cahier des charges § 19) car elle
  impacte aussi la machine à états du séquestre.
- **Catalogue à deux niveaux** : `PropertyType` étendu (appartement, maison, cour
  commune, terrain nu/agricole, magasin, local commercial, entrepôt) + `PropertyCategory`
  (`HABITATION` / `TERRAIN` / `COMMERCE`) stockée sur l'annonce pour l'indexation et
  la segmentation du baromètre. Règles de saisie par catégorie
  (`packages/domain/catalogue.ts`) : pièces requises ou non, meublé applicable ou non,
  bornes de surface.
- **Champs financiers conditionnels** : `loyerMensuel` / `avanceDemandee` /
  `cautionDemandee` deviennent nullables (location) ; `prixVente` ajouté (vente).
  `meuble` refusé hors location d'un logement (« jamais l'achat de maison meublée »).
  `referenceFonciere` obligatoire pour une vente.
- **Plafonds loi n°2019-576** appliqués uniquement `LOCATION` + `HABITATION`. Décision
  d'Ismaël : sur le **bail commercial**, avance et caution sont **libres, seulement
  déclarées** (le plafond vise le bail d'habitation).
- **`RentSample` → `MarketSample`** (renommage + `transactionType`, `category`,
  `montant`) : un seul modèle pour loyers et prix, pré-requis d'un baromètre segmenté.
- **Baromètre = agrégat matérialisé** (`BarometreAgregat`) recalculé par `@Cron`
  quotidien (`BAROMETER_REFRESH_ENABLED`), + recalcul à la volée si la table est vide,
  + `POST /barometre/recalculer` (admin). Médiane/moyenne calculées en SQL
  (`percentile_cont`). Seuil d'exposition `BAROMETER_MIN_SAMPLE` (défaut 5).
- **Séquestre de vente hors périmètre M4** : une annonce `VENTE` se publie, se
  cherche, se discute ; l'escrow spécifique (arrhes + acte notarié) est cadré au M5.

**Livré — API**

- `POST /listings` accepte `transactionType`, `prixVente`, types élargis ; validation
  zod `superRefine` (surface selon catégorie, pièces, meublé, cohérence
  location/vente, plafonds légaux ciblés). `category` dérivée à l'écriture.
- Recherche `/listings` : filtres `transactionType`, `categorie`, `prixMin`/`prixMax` ;
  tri prix sur `prixVente` en mode vente. Assistant budget et solvabilité restent
  cantonnés à la location (mensualité).
- `GET /barometre` (public) — synthèse par commune + détail par type
  (loyer|prix au m² médian/moyen, fourchette, échantillon). `POST /barometre/recalculer`
  (admin).
- Data Lake : `search_event` et `listing_lifecycle_event` gagnent `transactionType` ;
  `MarketSample` alimenté à la publication pour location **et** vente.

**Livré — Web**

- Formulaire d'annonce : bascule Location/Vente, sélecteur de type groupé par
  catégorie, champs conditionnels (prix de vente vs loyer/avance/caution), meublé et
  pièces masqués quand hors sujet, aides de plafond adaptées au bail commercial.
- `/annonces` : onglets Tout / Location / Vente, filtre « Prix maximum » en mode
  vente, badge « À vendre / À louer » sur les cartes. Détail d'annonce : bloc prix de
  vente (avec rappel notaire/titre) vs bloc loyer, prix au m².
- `/barometre` (nouveau, public) : onglets location/vente, filtre commune, tableau de
  synthèse par commune + tableau détaillé par type. Lien dans l'en-tête.
- `/compte/annonces`, `/admin/annonces` : transaction et montant adaptés.

**Schéma / migrations** — `20260830090000_m4_marche_elargi` (enums `TransactionType`,
`PropertyCategory` ; `PropertyType` étendu ; `RentSampleSource` → `MarketSampleSource` ;
`Listing` : `transactionType`, `category`, `prixVente`, colonnes location nullables ;
`RentSample` → `MarketSample` + colonnes ; `analytics` : `transactionType`,
`loyerAffiche` → `montantAffiche`). `20260830093000_m4_barometre` (`BarometreAgregat`).

**Seed** — 8 annonces de démonstration couvrant les cas (studio meublé, 2 pièces, 3
pièces, villa non desservie, cour commune, villa à vendre, terrain à vendre, magasin
en location) + historique de marché synthétique (~90 `MarketSample`) pour que le
baromètre soit lisible dès le premier lancement + recherche sauvegardée de type vente.

**Tests** — 78 domain (dont `catalogue` : familles, règles, meublé, plafonds ;
`barometre` : médiane/moyenne/agrégat sous et au-dessus du seuil ; `schemas/listing` :
vente terrain/maison, bail commercial, meublé refusé) + 12 api (dont défaut
`BAROMETER_REFRESH_ENABLED`). E2E `docker compose` M4 (voir plus bas).

**Prochaine étape** : jalon M5 — séquestre + simulateur Mobile Money (initiation /
webhook / statut / remboursement ; `analytics.transaction_outcome`).

---

## 2026-08-28 — Réorganisation de la feuille de route + Jalon M5 : sécurité & durcissement

**Contexte** : Ismaël a demandé de « mettre le paquet sur la sécurité » **avant** tout
flux d'argent, pour ne pas être piraté ni victime de détournement au lancement. La
feuille de route est réorganisée : la sécurité devient un jalon à part entière
(**M5**), le séquestre passe en **M6**, et les idées de `question.txt` sont cadrées en
jalons M8–M11 (voir cahier des charges § 20).

**Nouvelle séquence** : M5 Sécurité → M6 Séquestre + Mobile Money → M7 Chat →
M8 Confiance & Support → M9 Monétisation → M10 Prix suggéré → M11 Place de marché de
services → M12 Mobile + docs. Décisions de cadrage : location **gratuite à publier**,
monétisation au séquestre + options opt-in (jamais de péage de dépôt) ; les services
additionnels (déménagement / ménage) démarrent en simple capture d'intérêt.

**Audit de départ** : l'authentification était déjà solide (argon2id, rotation +
détection de réutilisation du refresh, message de login générique, journal d'audit).
Failles corrigées ce jalon : **aucune limitation de débit** (critique), **37
vulnérabilités npm** dont 1 critique et 14 high, conteneurs en root, Swagger exposé en
prod, secrets faibles non refusés, pas de CI de sécurité.

**Livré** :

- **Limitation de débit** — `@nestjs/throttler` v5 sur stockage **Redis**
  (`RedisThrottlerStorage`, cohérent multi-instance), garde `ProxyThrottlerGuard`
  (IP réelle via `trust proxy`, santé/docs exemptées). 120 req/min global ;
  `register` 5/min, `login` 10/min, `refresh` 20/min.
- **Verrou anti-bruteforce** — `LoginAttemptService` (Redis) : compte les échecs
  par téléphone **et** par IP, verrou 429 au-delà de `LOGIN_MAX_ATTEMPTS` dans la
  fenêtre, remise à zéro à la connexion réussie.
- **Garde-fou de configuration** — `assertProductionHardening` : en prod, refus de
  démarrer si secret < 32 car., valeur de modèle, secrets JWT identiques,
  `S3_SECRET_KEY` / `DATABASE_URL` de dev, ou `CORS_ORIGINS` en `http` / `localhost`.
- **Filtre d'exception global** — `AllExceptionsFilter` : 500 générique par défaut,
  erreurs Prisma connues mappées (P2002→409, P2025→404) sans fuite de SQL / colonne,
  `requestId` sur chaque réponse d'erreur, détail complet en logs seulement.
- **Cookies de session `httpOnly` + CSRF (web)** — `SessionCookieService` : refresh
  token en cookie `httpOnly` + `Secure` (prod) + `SameSite=Strict`, chemin
  `/api/auth` ; access token en mémoire uniquement. `CsrfGuard` en double
  soumission sur `/auth/refresh` et `/auth/logout` (actif seulement si la requête
  utilise le cookie ; mobile / API non concernés). `GET /auth/csrf`. `refreshSchema`
  rendu tolérant (jeton dans le corps **ou** le cookie, corps absent accepté).
- **Durcissement transport** — `helmet` + HSTS + `Referrer-Policy: no-referrer`,
  `x-powered-by` retiré, corps borné à 100 ko (défaut NestJS), timeout 30 s,
  Swagger derrière `SWAGGER_ENABLED`, rédaction élargie des logs pino.
- **Conteneurs** — api et web sous l'utilisateur `node`, `no-new-privileges` +
  `cap_drop: ALL`, `HEALTHCHECK` dans les Dockerfiles, migrations via le binaire
  Prisma direct + `exec node` (arrêt propre), Postgres / Redis / MinIO liés à
  `127.0.0.1`.
- **Primitives du flux d'argent** (câblage en M6) — `WebhookVerifier`
  (HMAC-SHA256 sur corps brut, comparaison à temps constant, fenêtre anti-rejeu) et
  `IdempotencyService` (Redis, exécution unique par clé, 409 si course).
- **Dépendances** — overrides pnpm (`body-parser`, `qs`, `multer` corrigés), `sharp`
  0.33 → 0.35 (CVE libvips), `vitest` 2 → 3 (élimine la CVE critique), `express` en
  dépendance directe explicite. Il reste **5 avis high transitifs non exploitables**
  dans notre usage, listés et datés dans `security/audit-allowlist.json`
  (remédiation : `@nestjs/*` v11, d'ici 2026-11-28).
- **Outillage & CI** — `eslint-plugin-security`, `.semgrep.yml` (règles maison) +
  `pnpm security:sast`, `pnpm security:audit` (audit prod filtré par allowlist),
  `.gitleaks.toml` + `pnpm security:secrets`, `.github/workflows/ci.yml` (qualité +
  audit + secrets + Semgrep + build images + **Trivy** HIGH/CRITICAL), profil
  `docker-compose.security.yml` (SonarQube CE) + `sonar-project.properties`.
- **Documentation** — [docs/SECURITE.md](./SECURITE.md) : modèle de menace STRIDE,
  contrôles en place, vulnérabilités acceptées, **checklist de mise en production**,
  procédure d'incident, et **spécification du flux d'argent sécurisé** (grand livre
  `ledger_entry`, `payment_event`, machine à états transactionnelle `FOR UPDATE`,
  intégrité des montants) à implémenter en M6.

**Tests** : 81 domaine + **47 api** (nouveaux : `webhook-verifier` 9, `idempotency` 4,
`all-exceptions.filter` 7, `session-cookie.service` 5, `refreshSchema` 3, `env.schema`
durcissement 7). E2E `docker compose` M5 : **25/25** (en-têtes, cookies httpOnly + CSRF,
verrou bruteforce, rotation refresh, RBAC, filtre d'exception).

**Choix notables** :

- Pas de migration `@nestjs/*` v10 → v11 dans ce jalon (risque élevé, gain surtout
  cosmétique sur des CVE DoS non exploitables ici : l'API n'expose aucun endpoint
  multipart, les uploads passent en URL signée directe). Tracé pour début M6.
- `WebhookVerifier` / `IdempotencyService` livrés **testés mais sans route
  consommatrice** : ce sont des bibliothèques complètes, pas des placeholders ; M6
  les câble sur le module paiement.
- Stockage du compteur de débit dans Redis dès maintenant (et non en mémoire) pour
  ne pas avoir à re-faire ce choix si l'API passe à plusieurs instances.

**Prochaine étape** : jalon M6 — séquestre + simulateur Mobile Money, construit sur
les primitives M5 (initiation / webhook signé / statut / remboursement ; grand livre ;
`analytics.transaction_outcome`). Le séquestre de vente reste un flux distinct.

---

## 2026-08-31 — Jalon M6 : séquestre + simulateur Mobile Money

**Contexte** : premier jalon qui fait bouger de l'argent. Construit sur les primitives
livrées en M5 (`WebhookVerifier`, `IdempotencyService`). Objectif : qu'aucun montant ni
aucune transition d'état ne puisse être imposé par le client, et que tout mouvement de
fonds soit traçable et réconciliable.

**Livré** :

- **Grand livre en partie double** — `LedgerEntry` **append-only** (aucun `UPDATE`,
  aucun `DELETE` ; une correction = une écriture inverse). `LedgerService.postEntries`
  refuse un lot déséquilibré (`assertLivreEquilibre` : Σ débit = Σ crédit, tolérance
  nulle, entiers FCFA) et est idempotent sur la clé du lot. Contrôle d'intégrité
  (`GET /admin/escrow/integrite`, cron quotidien) : toute transaction déséquilibrée
  est une anomalie à geler.
- **Séquestre de location** — machine à états serveur (`EscrowService`), chaque
  transition dans `prisma.$transaction` avec **`SELECT … FOR UPDATE`** sur la ligne
  séquestre (pas de double-libération). Parcours : ouverture (montants recalculés
  serveur depuis l'annonce + config) → dépôt Mobile Money → webhook signé → fonds
  sécurisés → confirmation d'entrée du locataire → avance libérée au bailleur (ou
  remboursement si non conforme) → règlement automatique en fin de rétractation →
  bail actif + `analytics.transaction_outcome`. Litige à tout moment → arbitrage
  admin (rembourser / libérer / partage) qui ventile le solde restant du séquestre.
- **Séquestre de vente (flux distinct)** — `SaleEscrowService`, machine à états
  dédiée : arrhes (% du prix, montants **libres**, pas de plafond loi 2019-576) →
  compromis (vendeur/admin) → **constatation de l'acte notarié par un administrateur**
  → libération du net au vendeur. Annulation à tout moment → remboursement de
  l'acheteur.
- **Prestataire de paiement** — contrat `PaymentProvider` + `SimulatorProvider`
  pleinement fonctionnel : `SimulatorSweepService` (`@Interval`) joue le rôle du PSP
  et **émet un webhook signé HMAC** après `PAYMENT_SIMULATOR_DELAY_MS` — le chemin de
  vérification (signature sur corps brut, fraîcheur anti-rejeu, déduplication
  persistante `PaymentEvent.providerEventId`, exécution unique `IdempotencyService`)
  est donc éprouvé en continu, exactement comme avec un PSP réel. Adaptateurs
  CinetPay / Bizao : à brancher sur le même contrat (`PAYMENT_PROVIDER`).
- **Intégrité des montants** — le montant rapporté par le webhook est comparé au
  montant recalculé serveur (tolérance 0) ; en cas d'écart, la transaction part en
  revue (`outcome=MONTANT_INCOHERENT`), le séquestre n'avance pas.
- **Fonds de garantie** — prélevé **sur la commission monbail** (`GUARANTEE_FUND_RATE`),
  n'alourdit pas ce que dépose le locataire ; tracé dans `GuaranteeFundEntry` et au
  grand livre (compte `FONDS_GARANTIE`).
- **Corps brut des requêtes** — `rawBody: true` dans `main.ts` pour vérifier la
  signature des webhooks à l'octet près ; la route `/webhooks/paiement/:provider` est
  **publique** (ni JWT ni CSRF) — sa seule authentification est la signature HMAC.
- **Web** — `/compte/sequestres` (+ `[id]` location et `vente/[id]`) : paiement Mobile
  Money, écran d'attente qui se met à jour tout seul, confirmation d'entrée, litige,
  annulation, historique. Boutons « Réserver via séquestre » / « Faire une offre
  sécurisée » sur `/annonces/[id]`. `/admin/sequestres` : liste, badge d'intégrité du
  grand livre, arbitrage des litiges, constatation de l'acte notarié.
- **Schéma** — nouveaux modèles `LedgerEntry`, `PaymentEvent`, `SaleEscrowTransaction`,
  `SaleEscrowEvent` ; `Payment` gagne `saleEscrowId` + `idempotencyKey` unique ; enums
  `LedgerAccount` / `LedgerDirection` / `SaleEscrowState` ; `PaymentStatus` /
  `PaymentPurpose` réalignés sur `@monbail/domain` (aucune donnée existante).
  Migration `20260831090000_m6_sequestre_ledger`.

**Choix notables** :

- **Simulateur = webhook signé réel**, pas un raccourci interne : c'est le meilleur
  moyen d'avoir confiance dans la chaîne de vérification avant de brancher un PSP.
- **Fonds de garantie prélevé sur la commission** (et non ajouté au locataire) —
  décision de cadrage : la protection anti-fraude ne doit pas renchérir le service.
- **Mouvements internes vs encaissements** : l'argent qui **entre** dans le système
  (dépôt du locataire, arrhes de l'acheteur) est toujours piloté par webhook PSP
  vérifié ; les mouvements **au sein des livres de monbail** (séquestre → bailleur,
  → commission, → remboursement) sont décidés serveur puis matérialisés par un
  `Payment` de versement que le PSP confirme à son tour. Si un versement sortant
  échoue, c'est un incident d'exploitation (fonds bloqués → litige), documenté.
- **Séquestre de vente traité comme un flux à part entière** (schéma, service,
  machine à états, écrans) et non comme une variante de la location.
- **Pas de migration NestJS 11** (décision M5 maintenue) : hors périmètre de ce jalon.

**Tests** : 100 domaine (+19 : grand livre, machine à états de vente, ventilations
location/vente, schémas) + **62 api** (+15 : `LedgerService`, `SimulatorProvider` +
signature, `PaymentWebhookService` — signature invalide / mauvais secret / échec /
déduplication / sans correspondance / routage vente ; garde-fou `PAYMENT_WEBHOOK_SECRET`).
E2E `docker compose` M6 (**50/50**) :
parcours location complet, ventilation exacte (avance nette 190 000, fonds de garantie
1 500), règlement automatique + `transaction_outcome`, **sécurité des webhooks**
(signature invalide → 401, horodatage périmé → 401, montant altéré → revue sans
avancement, rejeu du même `eventId` → sans effet, pas de double écriture), flux vente
complet jusqu'à l'acte notarié, litige + arbitrage (partage 50/50), contrôle d'accès.

**Prochaine étape** : jalon M7 — chat temps réel (Socket.IO + adapter Redis,
anti-fuite de numéro).

---

## 2026-09-01 — Jalon M7 : chat temps réel

**Contexte** : donner aux parties un canal d'échange interne, temps réel, sans jamais
exposer les numéros personnels ni pousser hors de la plateforme (failles terrain
FT-16 / business FB-09). Une conversation par annonce, entre le locataire et le
bailleur.

**Livré** :

- **Transport** — `@WebSocketGateway` NestJS (Socket.IO), namespace `/chat`, monté
  hors du préfixe `/api`. `RedisIoAdapter` (2 clients ioredis, pub/sub) : plusieurs
  répliques de l'API peuvent diffuser les mêmes messages temps réel derrière un load
  balancer (`CHAT_REDIS_ADAPTER_ENABLED`, coupé en mono-instance / test).
- **Authentification WebSocket** — middleware de namespace qui **bloque la poignée de
  main** tant que l'access token JWT (passé dans `handshake.auth.token`, ou l'en-tête
  `Authorization`) n'est pas vérifié ; un socket au jeton invalide/expiré est refusé
  avant tout message. Les gardes HTTP globales (`JwtAuthGuard`, `RolesGuard`,
  `KycVerifiedGuard`, `ProxyThrottlerGuard`) court-circuitent proprement sur les
  contextes non-HTTP.
- **REST = seule voie d'écriture** — `POST /chat/conversations`,
  `POST /chat/conversations/:id/messages`, `POST /chat/conversations/:id/lu`,
  `GET /chat/conversations[/:id]` (historique paginé par curseur `before=`). Le
  WebSocket ne fait que **diffuser** (`message:new`, `message:read`,
  `conversation:typing`) et n'écrit jamais en base : le chat reste fonctionnel même
  si le socket tombe.
- **Anti-fuite** — chaque message passe par `analyserMessageChat` (`@monbail/domain`) :
  le corps original est conservé (`Message.body`, modération / preuve), la version
  servie (`Message.bodyMasked`) a les numéros de téléphone **et les adresses e-mail**
  (même obfusquées : « nom (at) domaine point com ») retirés. L'expéditeur revoit son
  propre texte en clair ; toute autre personne reçoit la version masquée — l'émission
  temps réel se fait **par destinataire** (room `user:<id>`), jamais à la ronde, pour
  qu'aucune version non destinée ne fuite.
- **Signalement** — un message dont le score de gravité atteint
  `CHAT_FRAUD_SEVERITY_THRESHOLD` (défaut 3/5) ouvre un `analytics.fraud_signal`
  (`pattern=CHAT_FUITE_COORDONNEES:…`), journalise (`AuditLog`
  `CHAT_MESSAGE_SUSPECT`, IP pseudonymisée) et notifie les administrateurs
  (`CHAT_ALERTE_FRAUDE`).
- **Pièces jointes** — nouvelle finalité d'upload `CHAT_ATTACHMENT` (stockage privé
  `chat/<userId>/…`, lecture par URL signée GET) ; le service refuse une clé qui
  n'appartient pas à l'expéditeur. Pas d'OCR des images en M7 → cahier des charges
  § 19.
- **Web** — `/compte/messages` (liste, pastille de non-lus dans l'en-tête),
  `/compte/messages/[id]` (fil temps réel : bulles, indicateur de frappe, accusés
  « Envoyé / Lu », join de la room à la connexion, marquage lu automatique). Bouton
  « Contacter le bailleur » sur `/annonces/[id]`. `ChatSocketProvider` : une seule
  connexion Socket.IO pour la session, jeton fourni au handshake par callback (donc
  toujours frais après un rafraîchissement).
- **Schéma** — `Message` gagne `attachments String[]`, `raisons String[]`,
  `severite Int`. Migration `20260901090000_m7_chat` (add-column seul, aucune
  donnée touchée).

**Choix notables** :

- **Auth par le token, pas par le cookie** : le refresh (`mb_rt`) est `httpOnly`
  donc illisible en JS ; et un client mobile n'a pas de cookie. Le handshake porte
  l'access token, court et renouvelable.
- **Émission par destinataire** plutôt que par room de conversation : c'est la seule
  façon de garantir que la version masquée et la version en clair ne se croisent
  jamais. La room `conv:<id>` ne sert qu'à la frappe et aux accusés de lecture.
- **Détection large, faux positif assumé** : masquer un fragment anodin est
  préférable à laisser passer un numéro. Le score de gravité, lui, est prudent
  (il faut au moins une séquence numérique + un mot-clé, ou un e-mail, pour
  déclencher un signalement).
- **Pas de migration NestJS 11** (décision M5 maintenue).

**Tests** : 107 domaine (+7 : gravité `analyserMessageChat`, masquage e-mail, schémas
chat) + **69 api** (+7 : `ChatService` — masquage expéditeur/destinataire, refus de
pièce jointe étrangère, signalement au-delà du seuil, message anodin sans signalement,
non-participant, propriétaire interdit d'ouverture, accusé de lecture). E2E
`docker compose` M7 (**33/33**) : ouverture idempotente, masquage numéro + e-mail,
corps original conservé en base, signalement + alerte admin, accusés de lecture,
pagination par curseur, contrôle d'accès (tiers 403, anonyme 401, corps vide 400),
**WebSocket** (socket authentifié connecté, jeton invalide rejeté, `message:new` reçu
en temps réel et masqué pour le destinataire).

**Prochaine étape** : jalon M8 — confiance & support (signalements consolidés,
médiation adossée au séquestre, badges vérifiés, centre d'aide, page transparence).

---

## 2026-09-02 — Jalon M8 : confiance & support

**Contexte** : la crédibilité est le nerf de la guerre pour une marketplace de bail
(note `question.txt` : « devenir la référence comme Wave »). Ce jalon outille la
confiance (réputation transparente, page publique de chiffres) et le support
(centre d'aide, tickets, médiation). Il embarque aussi deux corrections
(`docs/CORRECTIONS-A-FAIRE.md`).

**Livré** :

- **Centre d'aide** — `HelpArticle` (Markdown, CRUD admin `PUT/DELETE /admin/aide`,
  lecture publique `GET /aide[/:slug]`), 7 articles FR au seed (séquestre, arnaques,
  vérifier une annonce, caution, litige, KYC, démarrage). Web `/aide`, `/aide/[slug]`
  (rendu Markdown maison, sans HTML arbitraire), `/aide/contact`.
- **Support** — `SupportTicket` + `SupportMessage` (fil), catégories, priorité,
  statuts, assignation, **notes internes** (invisibles de l'usager). `POST/GET
  /support/tickets[/:id][/messages]` côté usager ; `GET/POST /admin/support[/:id]`
  côté agent (répondre, changer statut/priorité, assigner). Coordonnées du support
  (`GET /support/contact`) → liens `wa.me` / `tel:` / `mailto:`. Notifications
  in-app à chaque réponse ou changement de statut. Web `/compte/support[/:id]`,
  `/admin/support`.
- **Médiation des litiges** — `DisputeMessage` adossé au `Dispute` existant. Le
  premier message fait passer le litige `OUVERT → INSTRUCTION`. Parties et médiateur
  (admin) échangent (`GET/POST /escrow/:id/mediation`,
  `/admin/escrow/litiges/:id/mediation`) — **les coordonnées y sont masquées**
  comme dans le chat. L'arbitrage n'est pas modifié ; le fil affiche la décision
  une fois tranchée. Panneau web dans `/compte/sequestres/[id]` et
  `/admin/sequestres`.
- **monbail Score** — `packages/domain/src/reputation.ts` : score **100 %
  déterministe** (base 50, bornes 0–100), poids fixes par motif, plafonds de
  contribution par motif (`ANCIENNETE` ≤ 12, `TRANSACTION_ABOUTIE` ≤ 25…).
  `ScoreEvent` append-only, idempotent sur `(userId, factKey)`. `ScoreService`
  recalcule à chaque fait + `@Cron` nocturne (ancienneté, KYC). Hooks : KYC
  vérifié (+15), location aboutie (+5 pour les deux parties), litige perdu (−12) /
  gagné (+3), message masqué en médiation/chat (−2). `GET /compte/score` (détail
  ligne à ligne, « pourquoi mon score »), `GET/POST /admin/score/:userId[/ajustement]`.
  Badges branchés dessus (`TRES_FIABLE` ≥ 80, `FIABLE` ≥ 65, `A_SURVEILLER` < 35).
  Web `/compte/score` (jauge + détail).
- **Page transparence** (publique) — `GET /transparence` : annonces publiées /
  vérifiées, comptes vérifiés, transactions sécurisées, montant séquestré cumulé
  (arrondi à la centaine de milliers), litiges ouverts / résolus, délai **médian**
  de résolution, tentatives de fraude bloquées, solde du fonds de garantie. Aucun
  identifiant ni montant individuel. Web `/transparence`.
- **Tableau de bord modération** — `GET /admin/tableau-de-bord` (compteurs : KYC,
  agréments, annonces, signalements, litiges, tickets, tickets urgents, transactions
  en revue, intégrité grand livre). Page `/admin` d'accueil + onglet dans la nav
  admin.
- **Correction C1** — `NonAdminGuard` : un compte `ADMIN` ne peut plus ouvrir de
  séquestre, faire une offre de vente ni démarrer une conversation (403).
  Séparation des pouvoirs — un admin ne doit pas pouvoir s'auto-arbitrer.
- **Correction C2** — masquage anti-fuite renforcé : `normaliserLeet` (sosies de
  chiffres collés à un chiffre), `masquerTokensObfusques` (token quasi-numéro :
  lettre isolée entre deux chiffres, ou ≥ 8 chiffres, ou leet), regex
  `NUMERO_INTERROMPU`. Faux positifs vérifiés (`150000f`, `15h30`, référence
  foncière) non déclenchés.
- **Schéma** — enums `HelpArticleCategory`, `SupportTicket{Category,Status,Priority}`,
  `ScoreEventReason` ; modèles `HelpArticle`, `SupportTicket`, `SupportMessage`,
  `DisputeMessage`, `ScoreEvent`. Migration `20260902090000_m8_confiance_support`
  (créations seules). Nouvelle finalité d'upload `CHAT_ATTACHMENT` (M7) — pas
  touchée ici.
- **Seed** — rendu tolérant : ne supprime que les annonces de démo sans
  transaction, saute la recréation si le compteur CIE existe (correction C4).

**Choix notables** :

- **Score indicatif, jamais bloquant** en M8 : il informe, il ne barre pas
  l'accès. Un seuil bloquant serait une décision produit distincte.
- **Score sans ML** (cohérent avec la ligne « pas de ML avant volume », § 18).
- **Médiation = fil, pas une nouvelle machine à états** : on réutilise
  `DisputeStatus` (`OUVERT → INSTRUCTION → TRANCHE → CLOS`).
- **Support sans e-mail sortant** : réponses en notification in-app ;
  WhatsApp = lien profond `wa.me` (pas d'API Business en M8).
- **Transparence = agrégats arrondis**, rien d'individuel.
- **C1 par une garde de route** plutôt qu'un check éparpillé dans chaque service.

**Tests** : 117 domaine (+10 : `reputation` — bornes, plafonds, détail, badges ;
`phone-redaction` — leet, token obfusqué, faux positifs) + **72 api** (+3 :
`ScoreService` — recalcul déterministe, idempotence, détail). E2E `docker compose`
M8 (**35/35**) : centre d'aide, transparence publique, tableau de bord (admin 200 /
usager 403), monbail Score (KYC → 65, détail, ajustement admin), **C1** (admin →
403 sur séquestre et conversation), support (ticket, note interne cachée à
l'usager / visible de l'admin, notifications), médiation (INSTRUCTION au 1er
message, réponse médiateur, coordonnées masquées, arbitrage → `LITIGE_PERDU` /
`LITIGE_GAGNE`, décision affichée dans le fil).

**Prochaine étape** : jalon M9 — monétisation (commission séquestre configurable,
boosts d'annonce, pack « vente sécurisée », reçus ; location gratuite à publier).

---

## 2026-09-03 — Jalon M9 : monétisation

**Contexte** : mettre en place le moteur de revenus, sans casser la liquidité du
marché. Question d'Ismaël (vente payante ?) tranchée : la **publication reste
gratuite**, la valeur payante est la **vente accélérée et rassurée** (pack). La
commission de séquestre, elle, devient **visible et assumée** (page tarifs).

**Livré** :

- **Barème `PricingConfig`** — une ligne unique (créée depuis l'environnement),
  **éditable par un admin** (`PATCH /admin/tarifs`) sans redéploiement.
  `PricingService` est la source de tous les tarifs. `GET /tarifs` public.
- **Boosts d'annonce** — `ListingBoost` (offres `REMONTEE_7J`,
  `MISE_EN_AVANT_14J`, `URGENT_30J`). `POST /listings/:id/boost` (propriétaire,
  KYC, `NonAdminGuard`) → `Payment` `BOOST_ANNONCE` → webhook simulateur signé →
  boost `ACTIF`, `Listing.boostedUntil` posé, écriture au grand livre
  (`PSP → COMMISSION_MONBAIL`), reçu émis. La recherche classe les annonces
  `boostedUntil` en tête (`nulls: last`) puis le tri demandé ; badge « ★ En
  avant ». `@Interval` de 60 s expire les boosts échus et recalcule
  `boostedUntil`.
- **Pack « vente sécurisée »** — `SalePackOrder` pour une annonce `VENTE`.
  `POST /listings/:id/pack-vente` → `Payment` `PACK_VENTE_SECURISEE` → webhook →
  order `ACTIF` + **mise en avant 14 j incluse** (boost sans paiement séparé) +
  reçu. Deux sous-tâches suivies par un admin (`POST /admin/pack-vente/:id/taches`) :
  vérification foncière (→ passe l'annonce en `DOCUMENTS_VERIFIES` + bonus de
  score) et photos pro. Les deux faites → order `TERMINE`.
- **Reçus** — `Receipt` numéroté séquentiel (`REC-2026-00001`, `sequence`
  `autoincrement`), émis à la confirmation d'un paiement de service **et** à la
  libération d'une commission de séquestre (location + vente, à destination du
  bailleur / vendeur). Découpage HT / TVA / TTC (`decouperTVA`), `tvaRate`
  configurable **à 0** (monbail non assujetti — placeholder fiscal documenté).
  `emit` idempotent sur `paymentId` ou `(escrowId, type)`. Page HTML imprimable
  (`window.print()`). `GET /compte/recus[/:id]`, `GET /admin/recus` (avec total
  encaissé).
- **Webhook** — `PaymentPurpose` gagne `BOOST_ANNONCE`, `PACK_VENTE_SECURISEE` ;
  `dispatch` route vers `MonetizationService.onPaid`.
- **Architecture** — nouveau `BillingModule` (`PricingService`, `ReceiptService`)
  sans dépendance vers les paiements ; `MonetizationModule` (boosts, pack). La
  dépendance mutuelle `PaymentsModule ↔ MonetizationModule` (le webhook route
  vers la monétisation, qui a besoin du `PAYMENT_PROVIDER` et de `LedgerService`)
  est gérée par `forwardRef`.
- **Web** — `/tarifs` (public), `/compte/annonces/[id]` (promouvoir : boost +
  pack), `/compte/recus[/:id]` (imprimable), `/admin/tarifs`, `/admin/recus`,
  `/admin/pack-vente` (workflow), badge « En avant » sur les cartes d'annonce,
  liens de nav (`Tarifs`, `Mes reçus`).
- **Schéma** — enums `BoostOffer`, `BoostStatus`, `SalePackStatus`,
  `SalePackTaskStatus`, `ReceiptType` ; modèles `PricingConfig`, `ListingBoost`,
  `SalePackOrder`, `Receipt` ; `Listing.boostedUntil`. Migration
  `20260903090000_m9_monetisation`.

**Choix notables** :

- **Publication et recherche gratuites, toujours.** Monétisation = commission de
  séquestre (rendue visible) + options **opt-in**. Jamais de péage de dépôt.
- **Vente payante = le pack, pas la publication** — rendre la simple publication
  de vente payante tuerait le volume et la liquidité.
- **Boost = achat sec**, encaissé direct en `COMMISSION_MONBAIL` (pas de
  séquestre). Le grand livre reste équilibré (paire PSP↔COMMISSION).
- **Reçus HT/TVA/TTC dès maintenant**, `tvaRate` à 0 — la structure est prête le
  jour où monbail devient assujetti.
- **Barème en base, éditable admin** — ajuster les prix ne doit pas demander un
  déploiement.
- **Vérif foncière + photos pro = workflow admin** (pas d'intégration cadastre /
  prestataire photo réelle en M9).
- **Pas de migration NestJS 11** (décision M5 maintenue).

**Tests** : 121 domaine (+4 : `pricing` — découpage TVA, numérotation, durée de
boost) + **76 api** (+4 : `ReceiptService` — numérotation séquentielle,
découpage TVA, idempotence sur `paymentId` et sur `(escrowId, type)`). E2E
`docker compose` M9 : tarifs public + ajustement admin, **C1** (admin → 403 sur
boost), achat de boost (webhook → `ACTIF`, `boostedUntil`, grand livre équilibré,
2000 en commission), recherche qui remonte l'annonce boostée + drapeau `enAvant`,
reçu du boost (numéro, HT=TTC, accès refusé à un tiers), pack vente (webhook →
`ACTIF`, mise en avant incluse, reçu ; admin termine les tâches → `TERMINE`,
annonce `DOCUMENTS_VERIFIES`, bonus de score), reçu de commission de séquestre
après un parcours complet, expiration du boost (drapeau `enAvant` retombe).

**Prochaine étape** : jalon M10 — prix suggéré (baromètre v2, suggestion
déterministe de loyer/prix au dépôt d'annonce, sans ML).

---

## 2026-09-04 — Jalon M10 : prix suggéré (baromètre v2)

Suggestion **déterministe** de loyer (location) ou de prix (vente) au moment du
dépôt d'une annonce, à partir des données du baromètre. Aucun apprentissage
automatique : c'est une médiane pondérée du prix au m² observé, multipliée par la
surface et arrondie à un palier commercial. Préfigure le *Dynamic Pricing Engine*
du § 18 du cahier des charges, qui remplacera cette heuristique par un modèle une
fois le volume suffisant.

- **Domaine** (`prix-suggere.ts`) — fonctions pures : `medianePonderee`,
  `arrondiCommercial` (paliers 5 k / 25 k / 100 k / 1 M / 5 M selon la magnitude),
  `construireSuggestion` (choix de la base la plus précise : quartier → commune+type
  → commune+catégorie → commune, sinon `null`), `positionnerPrix` (verdict
  `SOUS_MARCHE` / `COHERENT` / `AU_DESSUS` / `TRES_AU_DESSUS` d'après la fourchette
  ± 15 %). Libellés co-localisés.
- **API** — `PrixSuggereService` (module baromètre) : affine au **quartier exact**
  quand `MarketSample` y compte au moins `BAROMETER_MIN_SAMPLE` points (médiane
  calculée à la volée), sinon consomme `BarometreAgregat` de la commune. Endpoint
  `GET /barometre/prix-suggere` réservé aux rôles bailleur / gestionnaire / admin ;
  réponse `{ disponible, motif, seuilEchantillon, suggestion }` — `disponible:false`
  n'est **pas une erreur** (échantillon insuffisant). Flag `PRICE_SUGGESTION_ENABLED`.
- **Capture à la création** — `Listing.prixSuggere` et `Listing.prixSuggereEcart`
  (%) sont figés au dépôt de l'annonce (best-effort, ne bloque jamais la création).
  Ils historisent l'écart entre l'estimation et le montant réellement demandé —
  matière première du futur moteur de prix et de l'analyse de vacance.
- **Web** — composant `PrixSuggere` (panneau « prix du marché ») intégré au dépôt
  et à la modification d'annonce : montant conseillé, fourchette, prix au m²,
  fiabilité, nombre de comparables, bouton « Utiliser ce montant », et
  positionnement en direct du prix saisi. Rappel de l'écart figé sur `/compte/annonces`.
- **Schéma** — `Listing.prixSuggere Int?`, `Listing.prixSuggereEcart Float?`.
  Migration `20260904090000_m10_prix_suggere`.

**Choix notables** :

- **100 % déterministe, jamais bloquant.** La suggestion est indicative ; le
  bailleur reste libre de son prix. Aucune règle ne refuse une annonce sur cette base.
- **Le quartier prime quand les données existent** — c'est le niveau de finesse
  qui a de la valeur pour éviter la vacance, mais on n'y descend que si
  l'échantillon local est suffisant, sinon on remonte proprement.
- **Arrondi commercial** — un « loyer conseillé » à 247 350 FCFA n'inspire pas
  confiance ; on présente 250 000.
- **Écart figé en base** — capturé une fois à la création, pas recalculé, pour
  refléter la décision du bailleur à l'instant T.

**Tests** : **141 domaine** (+20 : `prix-suggere` — arrondi commercial, médiane
pondérée, chaîne de repli, verdicts de positionnement) + **81 api** (+5 :
`PrixSuggereService` — base commune+type, priorité quartier au-dessus du seuil,
quartier ignoré sous le seuil, indisponibilité, flag désactivé). E2E
`docker compose` M10 : insertion de points de marché synthétiques + recalcul de
l'agrégat, accès refusé au locataire (403), suggestion `COMMUNE_TYPE` (montant =
médiane × surface), affinage `QUARTIER_TYPE` au-dessus du seuil, repli
`COMMUNE_CATEGORIE`, indisponibilité sur commune sans donnée, capture
`prixSuggere` / `prixSuggereEcart` (+50 %) au dépôt d'une annonce. Régression
M6 / M7 / M8 / M9 au vert.

**Prochaine étape** : jalon M11 — place de marché de services (déménagement,
ménage), en commençant par une capture d'intérêt à la réservation.

---

## 2026-09-05 — Jalon M11 : place de marché de services (déménagement & ménage)

Deux services additionnels à l'emménagement (note `question.txt`) : le
**déménagement** des biens vers le nouveau logement et le **ménage** de la
nouvelle demeure. Conformément à la feuille de route, cette première étape se
limite à une **capture d'intérêt** — pas encore de paiement par la plateforme ni
de mise en concurrence des prestataires (phase 2, § 21 du cahier des charges).

- **Domaine** (`services.ts`) — barème **entièrement déterministe**, versionné en
  clair comme les poids du monbail Score. `tailleLogement(surface, pièces)` retient
  le critère le plus contraignant (PETIT / MOYEN / GRAND / TRES_GRAND).
  `estimerService` : base par gabarit (ménage 20 k → 80 k ; déménagement 45 k →
  250 k), × facteur de distance (même commune / Grand Abidjan ×1,25 / intérieur
  ×1,8), + surcoût d'étages sans ascenseur (8 k / niveau, plafond 8), × options
  (emballage +20 %, ménage approfondi +40 %, vitres +5 k). `arrondiService` cale
  au multiple de 5 000, plancher 10 000 ; fourchette ± 20 %. La liste des
  hypothèses retenues est renvoyée pour affichage.
- **API** (`services/`) — `POST /services/estimation` **public** (calcul pur, sans
  persistance ; utile aussi au futur mobile). `POST /services/demandes` (usager
  **non-admin** — `NonAdminGuard`) fige l'estimation dans `ServiceRequest`
  (référence `SRV-XXXXX`), notifie les admins. `GET /services/demandes[/:id]`,
  `POST …/annuler` (tant que non réalisée), `POST …/avis` (note 1–5 une seule
  fois, après réalisation → recalcul de `noteMoyenne` / `nbAvis` du prestataire).
  Côté admin : `GET/POST /admin/services/demandes[/:id]` (statut, devis ferme,
  date, affectation d'un prestataire, message usager, **note interne** masquée
  côté usager), `GET/POST /admin/services/prestataires[/:id]` (annuaire vérifié
  hors plateforme, pas d'auto-inscription). Garde-fous : devis obligatoire avant
  `DEVIS_ENVOYE`, date avant `PLANIFIEE` ; le téléphone du prestataire n'est
  communiqué qu'une fois l'intervention planifiée. Flag
  `SERVICE_MARKETPLACE_ENABLED` (l'estimation reste calculable même désactivé).
- **Web** — `/services` (landing publique : deux offres, estimateur en direct via
  la fonction domaine — instantané, sans réseau —, annuaire des prestataires),
  `/services/demande` (formulaire complet + aperçu d'estimation, dépôt),
  `/compte/services[/:id]` (suivi par étapes, devis, annulation, notation),
  `/admin/services` (onglets Demandes / Prestataires). Relance « préparer votre
  emménagement » sur `/compte/sequestres/:id` dès les fonds sécurisés. Entrées de
  nav (`Services`, carte `/compte`, onglet admin).
- **Schéma** — enums `ServiceType`, `ServiceRequestStatus`, `LogementTaille`,
  `ServiceDistance` ; modèles `ServiceProvider` (dont `communes Commune[]`,
  `noteMoyenne`, `nbAvis`) et `ServiceRequest` (contexte logement + options +
  estimation figée + suivi + avis). Migration `20260905090000_m11_services`.
  4 prestataires de démonstration ajoutés au seed.

**Choix notables** :

- **Barème déterministe, pas de devis « boîte noire ».** L'usager voit le montant
  **et** les hypothèses qui le composent. Reproductible : le web calcule l'aperçu
  côté client avec la même fonction que le serveur fige au dépôt.
- **Capture d'intérêt d'abord.** Aucun encaissement, aucune écriture au grand
  livre : le risque et la surface d'attaque financière sont nuls. Le paiement
  plateforme suivra quand le flux prestataires sera rodé.
- **Prestataires référencés, pas de marketplace ouverte.** L'équipe monbail
  qualifie chaque demande et choisit le prestataire — cohérent avec la promesse
  anti-fraude ; la mise en concurrence viendra plus tard.
- **`NonAdminGuard` sur le dépôt** (cohérence C1 : un admin ne se comporte jamais
  en usager du marché).
- **Pas de migration NestJS 11** (décision M5 maintenue).

**Tests** : **153 domaine** (+12 : `services` — gabarit, arrondi, bornage des
étages, barème ménage / déménagement, déterminisme) + **90 api** (+9 :
`ServicesService` — délégation au barème, estimation figée + référence + notif,
place de marché désactivée, annulation impossible après réalisation, notation
conditionnée + recalcul de la moyenne prestataire, devis obligatoire avant envoi,
notification au changement de statut). E2E `docker compose` M11 **28/28** :
contenu public, estimation déterministe (ménage approfondi, déménagement multi-
options), dépôt refusé à l'admin (403), estimation figée au dépôt, note interne
masquée, chaîne qualification → devis (garde-fou) → affectation → planification
(garde-fou) → réalisation, téléphone prestataire révélé après planification,
avis unique + recalcul de la moyenne. Régression M6 50 / M7 33 / M8 35 / M9 29 /
M10 20 au vert.

**Prochaine étape** : jalon M12 — client mobile natif (Expo) + documentation
finale, puis **audit global** du projet (`docs/CORRECTIONS-A-FAIRE.md`).

---

## 2026-09-07 — Jalon M12 : application mobile (Expo) + audit global

**Contexte** : dernier jalon de construction. Le produit est complet côté web ;
il manquait le client mobile — or l'essentiel du trafic ivoirien est sur
smartphone. M12 livre l'app **et** clôt le parcours par un audit de tout le
projet.

**Livré — `apps/mobile` (nouveau paquet du workspace)** :

- **Stack** : Expo SDK 54 (React Native 0.81, React 19.1, nouvelle
  architecture), **expo-router 6** (routes typées), `@tanstack/react-query 5`
  (identique au web), `socket.io-client` pour le namespace `/chat`,
  **expo-secure-store** pour le refresh token. `@monbail/domain` consommé en
  workspace (enums, schémas Zod, `estimerService` & co. partagés à l'octet
  près ; les formulaires connexion/inscription valident côté client avec
  `loginSchema` / `registerSchema`).
- **Session mobile** : pas de cookie `httpOnly` — l'access token vit en mémoire,
  le refresh token dans le trousseau chiffré de l'OS. L'API acceptait déjà
  (depuis M5) le refresh token dans le corps JSON et n'impose pas de contrôle
  anti-CSRF aux clients sans cookie ; rotation du refresh token réécrite
  systématiquement dans le trousseau.
- **Écrans** (cœur locataire / acheteur) : Rechercher (budget + commune +
  résultats), détail d'annonce → **Réserver** (`POST /escrow`) / **Contacter le
  bailleur** (`POST /chat/conversations`), Mes séquestres → détail (financer via
  Mobile Money, confirmer l'entrée, ouvrir un litige), Messagerie (fil temps
  réel, envoi, accusés de lecture), Alertes (fil in-app + tout marquer lu),
  Compte (profil, monbail Score, déconnexion). Les parcours lourds (KYC, dépôt
  d'annonce, reçus, services) restent sur le web, vers lequel l'app renvoie.
- **Monorepo** : `metro.config.js` réglé pour pnpm (watchFolders + nodeModulesPaths,
  conforme au guide Expo). `pnpm.overrides` force un `@types/react` unique
  (`19.2.18`) pour tout le workspace — sinon web (19.2.x) et Expo (~19.1.x)
  entrent en conflit et `tsc` du web casse (`TS2742`). `expo.install.exclude`
  pour `@types/react`, `@types/react-dom`, `typescript` (voir C8).

**Vérification mobile** : `tsc --noEmit` **vert**, `eslint` **vert**,
**`expo-doctor` 18/18**, **`npx expo export --platform android` réussit**
(bundle Hermes 3,58 Mo) — la résolution de `@monbail/domain` par Metro et la
compilation de tous les écrans sont donc prouvées. L'app n'a pas été lancée sur
simulateur/appareil dans cet environnement (ni émulateur ni Expo Go
disponibles) : à faire côté Ismaël via `pnpm --filter @monbail/mobile start`.

**Audit global** (résultats détaillés dans `docs/CORRECTIONS-A-FAIRE.md`) :

- Machines à états séquestre (location + vente) : verrouillage `FOR UPDATE` et
  recalcul serveur des montants intacts ; `NonAdminGuard` couvre bien les routes
  ajoutées après C1 (M9, M11).
- Code : zéro `TODO`/placeholder oublié, zéro `any`/`@ts-ignore`,
  `eslint-disable` tous justifiés. `typecheck` / `lint` / `test` au vert sur les
  quatre paquets.
- Enums Prisma ↔ domaine : **seule `C3` (`DepositState`) diverge encore** ;
  toutes les autres (états séquestre, `PaymentPurpose`, `ListingStatus`,
  `ScoreEventReason`…) sont alignées.
- Nouveaux constats : **C5** (`<img>` non optimisé côté web — perf mobile),
  **C6** (libellés FR + `notificationTexte` dupliqués web/mobile → extraire dans
  le domaine), **C7** (pas de suite E2E versionnée — la non-régression n'est pas
  rejouable par la CI), **C8** (versions `@types/react` / `typescript` figées
  hors des attentes d'Expo, délibéré, à revoir à la prochaine montée).
- Sécurité : M11 puis M12 n'ajoutent pas de surface financière. Nouvel avis
  transitif `image-size` (chaîne d'outils Expo, strictement build-time) ajouté à
  `security/audit-allowlist.json` avec justification datée ; `pnpm security:audit`
  repasse au vert (7 avis couverts).

**Tests** : 153 domaine + 90 api (inchangés — M12 n'ajoute pas de logique
métier ; l'app mobile réutilise `@monbail/domain`). CI (`pnpm lint/typecheck/test`
via Turbo) couvre désormais `apps/mobile` automatiquement.

**Docker non reconstruit** : aucune modification du code exécuté par l'API ou le
front web (l'`@types/react` override et l'allowlist n'affectent que l'outillage
de build/typage). Les images `monbail-api` / `monbail-web` de M11 restent
valides.

**Décisions** :

- **Expo managé, pas de bare workflow.** Pour un MVP mobile, éviter d'entretenir
  du natif ; les mises à jour OTA restent possibles.
- **Un seul thème clair.** Le mode sombre système est peu utilisé sur la cible ;
  un thème unique supprime une classe de bugs de contraste.
- **L'app cible d'abord le locataire / acheteur.** Les écrans propriétaire /
  agence / admin ne sont pas repris — le web les couvre déjà et bien.
- **Quasi-temps-réel par polling + WebSocket pour le chat uniquement.** Pas de
  notifications push natives dans ce jalon (`expo-notifications` plus tard).

**État du projet** : les douze jalons de construction (M0 → M12) sont livrés.
Le socle est là — web complet, API durcie, séquestre + grand livre, chat,
confiance, monétisation, prix suggéré, place de marché de services, app mobile.
Restent : traiter le registre `docs/CORRECTIONS-A-FAIRE.md` (C3, C5–C8), le
paiement Mobile Money réel (aujourd'hui simulateur), et les évolutions § 18–21
du cahier des charges.

---

## 2026-09-07 — Registre de corrections : C3, C5, C6, C7

Première passe sur le registre ouvert par l'audit M12.

- **C3 — `DepositState` réconcilié** (commit `dc2e94c`). L'enum de
  `@monbail/domain` adopte les valeurs Prisma (`DETENUE` /
  `RESTITUEE_LOCATAIRE` / `VERSEE_PROPRIETAIRE` / `PARTAGEE` / `EN_LITIGE`),
  plus parlantes. Personne ne consommait l'ancienne → pas de migration. Plus
  aucune divergence d'enum Prisma ↔ domaine.
- **C6 — libellés FR centralisés** (commit `dc2e94c`). ~25 maps
  `Record<Enum, string>`, les formateurs (`formatXOF`/`formatDate`/
  `formatChatTime`/`montantAnnonce`) et `notificationTexte` quittent
  `apps/{web,mobile}/src/lib/labels.ts` pour `packages/domain/src/labels.ts`.
  Les deux fichiers clients ne font plus que ré-exporter + porter les tonalités
  de badges `*_TONE` (charte propre à chaque client). Zéro fichier consommateur
  touché.
- **C5 — `next/image`** (commit `b2c35bb`, **partiel**). Les 3 `<img>` bruts du
  web passent à `next/image` via un loader maison (`src/lib/image-loader.ts`)
  qui sert l'URL du stockage telle quelle — l'optimiseur `/_next/image` est
  inutilisable en conteneur (URL publique MinIO non joignable depuis le serveur
  Next). Gain : zéro décalage de mise en page, `lazy` / `async` / `priority`.
  Le redimensionnement serveur (variantes de taille au filigranage) reste à
  faire.
- **C7 — suite E2E versionnée** (commit `e45b463`, **partiel**). Les 10 scripts
  E2E des jalons M2 → M11, jusqu'ici jetés après chaque jalon, sont récupérés
  dans `tests/e2e/` avec un runner (`run.sh`, ré-ensemence + purge Redis entre
  scripts), un README et un **job CI `e2e`** (monte `docker compose`, ensemence,
  lance la suite). `m5` → `m11` passent (25 + 50 + 33 + 35 + 29 + 20 + 28
  assertions). `m2` / `m3` / `m4a` sont désynchronisés depuis l'élargissement du
  schéma d'annonce (M4) — dans le dépôt, hors du run par défaut, à remettre à
  jour.

`C8` reste en veille (versions figées, à revoir à la prochaine montée Expo/TS).

---

## 2026-09-08 — Paiement Mobile Money réel : adaptateur CinetPay

**Contexte** : jusqu'ici le seul prestataire de paiement était le simulateur.
C'est le dernier vrai manque pour un produit « production-ready ». CinetPay est
l'agrégateur Mobile Money dominant en Côte d'Ivoire (Orange, MTN, Moov, Wave via
un seul contrat).

**Livré** :

- **Contrat `PaymentProvider` étendu** : en plus d'`initiate`, une méthode
  `parseWebhook` — **chaque PSP vérifie sa propre signature et normalise sa
  charge** au format interne. `PaymentWebhookService` garde le reste, identique
  pour tous : déduplication persistante, exécution unique, routage métier,
  journalisation. Un webhook pour un PSP inactif → 404.
- **`CinetPayProvider`** (`PAYMENT_PROVIDER=cinetpay`) :
  - `initiate` → `POST /v2/payment` → **URL de page hébergée** (`redirectUrl`),
    propagée par `fund` / `fundArrhes` jusqu'au web (`window.location`) et au
    mobile (`Linking.openURL`). Montant XOF arrondi au multiple de 5 (règle
    CinetPay) ; l'écart ≤ 4 FCFA est capté par le contrôle d'intégrité de
    montant existant.
  - `parseWebhook` → vérifie l'en-tête **`x-token`** (HMAC-SHA256, concaténation
    ordonnée des champs, clé secrète, comparaison constante), **puis** interroge
    **`POST /v2/payment/check`** pour le statut faisant foi (jamais le seul
    webhook). `ACCEPTED` → `payment.succeeded`, `REFUSED` → `payment.failed`,
    non terminal → tracé sans transition.
  - **Versements sortants** (API Transfer) non branchés à ce stade :
    `initiate({ payout })` lève une erreur explicite. *(Branchés au jalon M21 —
    voir 2026-09-10.)*
- **`SimulatorProvider`** : la vérification `timestamp.body` (inchangée) migre
  dans son `parseWebhook`. Le `SimulatorSweepService` reste inerte hors mode
  `simulator`.
- **Durcissement production** (`assertProductionHardening`) : refuse
  `PAYMENT_PROVIDER=simulator`, exige `CINETPAY_API_KEY` / `SITE_ID` /
  `SECRET_KEY` quand `cinetpay`, exige `API_PUBLIC_URL` HTTPS public (compose le
  `notify_url`). Nouvelles clés : `API_PUBLIC_URL`, `PAYMENT_RETURN_URL`,
  `CINETPAY_BASE_URL/API_KEY/SITE_ID/SECRET_KEY`.

**Choix** :

- **`/v2/payment/check` fait foi**, pas le webhook. Un webhook signé prouve
  l'authenticité de l'émetteur, pas la réalité du paiement — CinetPay le
  recommande explicitement.
- **Page hébergée**, pas de charge directe : l'UX Mobile Money CI (choix de
  l'opérateur, saisie du code) est celle de CinetPay ; on redirige.
- **Un seul PSP à la fois** (`PAYMENT_PROVIDER`). Le `:provider` de la route
  webhook devient un contrôle de cohérence.
- **Simulateur conservé** comme défaut hors production et socle des E2E.

**Tests** : 101 api (+11 : `CinetPayProvider` — refus versement / sans clés,
init + arrondi + notify_url, x-token invalide, ACCEPTED/REFUSED/PENDING via
`/check`, `mapOperator` ; `env.schema` — refus simulateur en prod, clés CinetPay,
`API_PUBLIC_URL`). Le `parseWebhook` du simulateur est couvert par les 7 tests
existants de `PaymentWebhookService` (réécrits pour le nouveau contrat). E2E
`docker compose` : m6 (séquestre) et m9 (monétisation) rejoués — le chemin
webhook simulateur refactoré passe toujours.

---

## 2026-09-08 — Lot A : réinitialisation de mot de passe (« mot de passe oublié ») — `97b0d68`

**Contexte** : après le registre de corrections et l'adaptateur CinetPay, Ismaël a
transmis un lot de 5 demandes produit (résidences meublées courte durée, saisie de
localisation par carte / lien Google Maps, formulaire d'annonce adaptatif, refonte
UI/UX, réinitialisation de mot de passe). Plan présenté et séquencé A → C → B → D →
E. **Lot A** livré en premier : autonome, sécurité, à forte valeur.

**Livré** :

- **Module `messaging/`** — envois sortants derrière deux interfaces
  (`SmsProvider`, `MailProvider`). Fournisseur choisi au démarrage (`SMS_PROVIDER`,
  `MAIL_PROVIDER`).
  - `console` (défaut hors prod) : rien n'est envoyé, le message est journalisé et
    déposé dans Redis (`messaging:last:*`, TTL 600 s) pour l'outillage de test —
    **aucune route ne l'expose**.
  - `twilio` / `orange` (SMS), `smtp` / nodemailer (e-mail) : implémentations
    réelles d'après les docs officielles, **non validées contre un compte
    prestataire réel** ici ; inertes (erreur explicite) tant que leurs
    identifiants ne sont pas renseignés — même posture que l'adaptateur CinetPay.
- **`PasswordResetService` + `PasswordResetController`** (`/auth/mot-de-passe/*`) :
  - **anti-énumération** : `oublie` renvoie toujours `202`, même corps, compte
    connu ou non ;
  - **canal SMS + OTP** (défaut) : code 6 chiffres, TTL 10 min, ≤ 5 essais, échangé
    contre un jeton opaque à usage unique ;
  - **canal e-mail + lien signé** : jeton opaque dans l'URL
    `${WEB_APP_URL}/mot-de-passe-oublie/reinitialiser?token=…`, TTL 30 min ;
  - secrets **hachés** (SHA-256 + pepper), **un seul jeton actif** par compte,
    **plafond horaire par numéro** (5/h, Redis) en plus du `@Throttle` par IP ;
  - **rotation complète après succès** : mot de passe changé **+ tous les refresh
    tokens révoqués** ; nouveau mot de passe ≠ ancien ; compte suspendu exclu ;
  - audit (`AUTH_PASSWORD_RESET_*`) + notification in-app `MOT_DE_PASSE_REINITIALISE`.
- **Modèle Prisma `PasswordResetToken`** + migration
  `20260908090000_m13_reinit_mot_de_passe`.
- **Durcissement production** : `SMS_PROVIDER=console` refusé (le SMS est le canal
  par défaut) ; identifiants Twilio/Orange exigés selon le fournisseur ;
  `MAIL_SMTP_HOST` exigé si `MAIL_PROVIDER=smtp` ; `WEB_APP_URL` HTTPS public.
- **Web** : `/mot-de-passe-oublie` (assistant demande → OTP → nouveau mot de passe
  ou « e-mail envoyé »), `/mot-de-passe-oublie/reinitialiser` (page du lien
  e-mail), lien « Mot de passe oublié ? » sur `/connexion`.
- **Mobile** : écran `mot-de-passe-oublie` (canal SMS), lien depuis `connexion`.
- **Domaine** : `forgotPasswordSchema`, `verifyResetOtpSchema`,
  `resetPasswordSchema`, `PASSWORD_RESET_CHANNEL_LABEL`, cas `notificationTexte`.

**Choix** :

- **SMS par défaut** : le téléphone est toujours présent, l'e-mail est optionnel.
  Canal e-mail proposé mais silencieux si aucune adresse n'est connue (anti-fuite).
- **`console` interdit en production** plutôt que « best-effort » : un envoi
  silencieusement raté casserait la récupération de compte sans alerte.
- **Adaptateurs réels mais non testés** livrés quand même (pas de placeholder),
  posture identique à CinetPay — à valider en sandbox avec de vraies clés.

**Vérification** : domaine 161 tests (+8) ; api 116 tests (+15 :
`PasswordResetService` 10, `env.schema` 5). `typecheck` / `lint` verts sur les 4
paquets. E2E `docker compose` : nouvelle suite **`m13-mot-de-passe` 19/19**
(OTP, jeton consommé, ancien mot de passe rejeté, sessions coupées, lien e-mail,
anti-énumération, plafond horaire) ; suite complète rejouée sans régression.

**Reste du lot** : C (localisation carte/URL), B (meublé courte durée, 4 sous-lots),
D (formulaire adaptatif), E (refonte UI/UX). Voir `question.txt`.

## 2026-09-08 — Lot C : localisation par carte / lien Google Maps — `bda41b4`

**Contexte** : 2ᵉ item du lot produit d'Ismaël (séquence A→C→B→D→E). Les champs
« latitude » / « longitude » bruts du dépôt d'annonce étaient jugés trop
techniques pour une cible à dominante mobile. Objectif : carte interactive +
champ « coller un lien Google Maps ». Le stockage GPS et l'anti-doublon 60 m sont
inchangés — seule la **saisie** évolue.

**Livré** :

- **Domaine** (`geo.ts`) : `parseGeoFromText` (extrait `{lat,lng}` d'un lien
  Maps collé — `/@lat,lng`, `!3d…!4d…`, `?q=`, `/place/…`, ou coordonnées
  brutes), `isShortMapLink` (détecte `maps.app.goo.gl`), `googleMapsSearchUrl`,
  `estEnCoteDivoire`, `COMMUNE_CENTROIDS` (centre la carte selon la commune),
  `ABIDJAN_CENTER`. Schémas `geoResolveSchema` / `geoResolveResultSchema`.
- **API** — `POST /geo/resoudre` (authentifié, `@Throttle` 20/min). Lit d'abord
  les coordonnées dans le lien ; pour un lien raccourci, **suit la redirection
  côté serveur** (le navigateur ne peut pas lire la cible d'une redirection
  cross-origin) avec **garde SSRF** : hôtes Google / `goo.gl` uniquement, HTTPS
  obligatoire, 5 sauts max, timeout 5 s, tout écart audité
  (`GEO_LINK_HOST_REFUSE`). 422 si non reconnu. Env `GEO_LINK_RESOLUTION_ENABLED`.
- **Web** — dépendances `leaflet` + `react-leaflet` v5 (tuiles OpenStreetMap,
  **aucune clé Google**). Composants `carte/carte-position` (marqueur cliquable
  et déplaçable, recentrage sur la commune, champ lien, bouton « Ma position »)
  et `carte/carte-apercu` (lecture seule + « Ouvrir dans Google Maps »), tous
  deux en `dynamic(ssr:false)`. `compte/annonces/nouvelle` : la grille lat/lng
  est remplacée par la carte ; `annonces/[id]` : carte d'aperçu de la position.
- **Mobile** — `annonce/[id]` : bouton « Ouvrir dans Google Maps »
  (`Linking.openURL`) sous l'adresse. Pas de carte native embarquée (build natif
  Expo non testable ici — décision assumée, même posture que les providers SMS).

**Choix** :

- **OpenStreetMap / Leaflet plutôt que l'API Google Maps** : pas de clé à gérer
  ni de facturation, fonctionne hors ligne en CI, licence libre. Le lien collé
  par l'utilisateur reste un lien Google (usage le plus courant en CI).
- **Résolution des liens courts côté serveur** : `maps.app.goo.gl/xxx` ne porte
  pas les coordonnées ; le navigateur ne peut pas suivre la redirection
  (CORS). L'API le fait, derrière une allow-list d'hôtes stricte (anti-SSRF).
- **`geo` toujours obligatoire** : la position sert à la recherche de proximité
  et à la détection de doublons ; le formulaire bloque l'envoi sans repère.

**Vérification** : domaine 171 tests (+10 `geo`) ; api 123 tests (+7
`GeoService`, fetch mocké — dont le refus d'une redirection SSRF). `typecheck` /
`lint` verts sur les 4 paquets ; build web OK (Leaflet en chargement différé,
hors bundle de base). E2E `docker compose` : nouvelle suite
**`m14-localisation`** (lecture directe des coordonnées, coordonnées brutes,
position hors pays, rejet 422, authentification) ; suite complète sans régression.

**Reste du lot** : B (meublé courte durée, 4 sous-lots), D (formulaire adaptatif),
E (refonte UI/UX). Voir `question.txt`.

## 2026-09-08 — Lot B : location meublée courte durée (jalon `m15`) — `9fba2af`

**Contexte** : demande d'Ismaël (lot produit, point 1 de `question.txt`) —
résidences meublées / courte durée, loyer au jour, règlement intérieur, heures
d'entrée / sortie, **sans caution**, fonctionnement de type hôtel. Séquencé
A → C → **B** → D → E. Quatre arbitrages tranchés avec Ismaël avant de coder :
nouveau `TransactionType.COURTE_DUREE` (plutôt qu'un sous-mode de `LOCATION`) ·
libération des fonds à l'hôte **à l'arrivée + 24 h sans litige** · **3 politiques
d'annulation** au choix de l'hôte (flexible / modérée / stricte) · tout livré
en un jalon.

**Livré** :

- **Domaine** — `TransactionType.COURTE_DUREE`, enums `CancellationPolicy`,
  `ReservationStatus`, `ShortStayEscrowState`. Nouveau `courte-duree.ts` :
  `nuitsEntre`, `sejoursSeChevauchent` (intervalles demi-ouverts), `calculerSejour`
  (tarif journée / demi-journée + remise séjour prolongé), `calculerEscrowSejour`
  (ventilation **sans caution**), `politiqueRemboursement` (barème par politique,
  conservation de la somme garantie). Machine à états
  `short-stay-escrow-state-machine.ts`. Schémas `schemas/reservation.ts`
  (conditions du séjour embarquées dans `createListingSchema`, demande de
  réservation, décision hôte, devis, paiement, annulation, litige, arbitrage).
- **Prisma** — colonnes courte durée sur `Listing` (tarifs, règlement, heures,
  politique) ; modèles `Reservation`, `ReservationEscrow`,
  `ReservationEscrowEvent`, `ListingAvailabilityBlock` ; `Payment` /
  `LedgerEntry` gagnent `reservationEscrowId` ; `LedgerAccount` += `VOYAGEUR` /
  `HOTE`, `PaymentPurpose` += `DEPOT_SEJOUR` / `LIBERATION_HOTE`. Migration
  `20260908104942_m15_courte_duree`.
- **API** — module `reservations` : calendrier de disponibilité (`GET
  .../disponibilite` public), devis (`POST /reservations/devis` public),
  demande → décision hôte → **verrou de ligne `Listing` + revalidation
  anti-chevauchement** à l'acceptation (blocage calendrier immédiat).
  `ShortStayEscrowService` (dans `payments`) : séquestre dédié, recalcul serveur
  systématique, verrou `SELECT … FOR UPDATE`, grand livre en partie double,
  libération à l'arrivée + 24 h (cron + endpoint admin), barème d'annulation,
  expiration des demandes non payées, litige + arbitrage admin. Contrôle
  d'intégrité du grand livre étendu à `reservationEscrowId`.
- **Web** — formulaire de dépôt : 3e mode « Meublé courte durée » (bloc
  conditions du séjour, types restreints à l'habitation, meublé forcé, pas de
  loyer/caution). Détail d'annonce : carte « Règlement & séjour », panneau de
  réservation (dates + devis public + « Demander à réserver »).
  `/compte/reservations` (liste) et `/compte/reservations/[id]` (payer, confirmer
  l'arrivée, annuler avec aperçu du remboursement, ouvrir un litige).
- **Mobile** — écran annonce : conditions du séjour + demande de réservation
  (dates + devis) ; écran `reservation/[id]` (payer, arrivée, annuler, litige) ;
  section « Réservations courte durée » dans l'onglet séquestres.

**Choix** :

- **`TransactionType.COURTE_DUREE` dédié** : le code branche partout sur
  `transactionType` ; un flag `courteDuree` sur `LOCATION` aurait multiplié les
  conditions « si location ET pas courte durée » et le risque de régression sur
  le bail classique.
- **Séquestre courte durée séparé** (`ReservationEscrow`, comme `SaleEscrow`
  pour la vente) : machine à états, absence de caution et libération unique
  n'entrent pas dans le séquestre de location longue.
- **Blocage du calendrier à l'acceptation** (pas au paiement) : empêche l'hôte
  d'accepter deux demandes qui se chevauchent ; libéré si la demande expire,
  est refusée ou annulée. Verrou de ligne `Listing` pour sérialiser les
  acceptations concurrentes.
- **Reçu de commission** réutilise `COMMISSION_SEQUESTRE_LOCATION` (les lignes
  du reçu précisent « séjour courte durée ») — pas de nouvel `enum ReceiptType`
  pour éviter une seconde migration.

**Vérification** : domaine **208 tests** (+15 : `courte-duree`, machine à états,
schémas réservation, `createListingSchema` courte durée) ; api **123 tests**
(webhook courte durée mocké) ; `turbo run typecheck lint test` 11/11 ; build web
OK. Nouvelle suite E2E **`m15-courte-duree`** : devis public, demande, anti-
chevauchement (409), acceptation + séquestre sans caution, paiement (webhook
simulé) → fonds sécurisés, confirmation d'arrivée, libération à l'hôte + 24 h
(net = séjour − 8 %), barème d'annulation modérée (> 5 j → 100 %), grand livre
équilibré à chaque étape, rejet d'une réservation sur une location classique.

**Reste du lot** : D (formulaire de dépôt adaptatif, s'appuie sur `nouvelle/page.tsx`),
E (refonte UI/UX transversale). Voir `question.txt`.

## 2026-09-08 — Lot D : formulaire de dépôt d'annonce adaptatif (jalon `m16`) — `4b86e5c`

**Contexte** : demande d'Ismaël (lot produit, point 3 de `question.txt`) — « le
formulaire de dépôt doit s'adapter au type de bien (maison meublée, location,
vente, terrain…) ». Le formulaire existant adaptait déjà (conditions `isX ?`
imbriquées) mais était devenu un long scroll de ~620 lignes après le Lot B.
Arbitrages tranchés avec Ismaël : **assistant multi-étapes** (plutôt qu'une page
unique restructurée) et **inclure l'édition des conditions courte durée** dans la
page de modification (manque du Lot B).

**Livré** :

- **Domaine** — `formulaire-annonce.ts` : `plandeSaisieAnnonce(transaction, type)`
  renvoie les étapes ordonnées (nature → bien → localisation → conditions →
  rattachement → photos) et les drapeaux dérivés (pièces requises, meublé
  autorisé / forcé, plafonds loi 2019-576, référence foncière obligatoire,
  bornes et libellé de surface). `NATURES_DE_BIEN` (matrice transaction ×
  catégorie proposée — la courte durée uniquement pour un logement),
  `natureBienAutorisee`, `champAnnonceActif`. Fonctions pures, réutilisées par
  la création **et** la modification. `updateListingSchema` accepte désormais un
  bloc `courteDuree`.
- **API** — `ListingsService.update` extrait `courteDuree` du payload, le refuse
  hors annonce `COURTE_DUREE`, et l'aplati dans les colonnes du `Listing`.
  Correction au passage : le contrôle « pas de prix de vente » ne visait que la
  location, il vise maintenant tout ce qui n'est pas une vente.
- **Web** — `components/annonce/formulaire-annonce.tsx` : assistant 6 étapes,
  barre de progression cliquable (retour en arrière), validation par étape (pas
  d'avance tant qu'une étape est invalide), récapitulatif avant envoi. Étape 1
  « Nature du bien » = un choix pivot (Louer / Vendre / Courte durée × Logement /
  Terrain / Local, combinaisons invalides désactivées) qui reconfigure la suite.
  `nouvelle/page.tsx` réduit à un wrapper. `[id]/modifier/page.tsx` : 3 branches
  (location / vente / courte durée) au lieu de 2 — corrige l'affichage d'un champ
  « prix de vente » sur une annonce courte durée — et ajoute le bloc d'édition
  complet des conditions de séjour (tarif, règlement, horaires, politique).
- **E2E** — nouvelle suite `m16-formulaire-annonce` : `POST /listings` de bout en
  bout (upload signé MinIO + création) pour les 5 archétypes (location logement,
  courte durée, vente logement, vente terrain, bail commercial) ; rejets attendus
  (terrain en vente sans référence foncière, avance > 2 mois, courte durée sur
  terrain, courte durée avec loyer) ; `PATCH` des conditions courte durée +
  refus du bloc sur une location classique. **Aucune suite verte ne créait
  d'annonce via l'API jusqu'ici** (m2/m3/m4a périmées depuis M4).

**Choix** :

- **Descripteur déclaratif dans le domaine** plutôt que la logique
  d'affichage éparpillée dans le composant : une seule source de vérité pour
  « qu'est-ce qui s'applique à ce type de bien », testable, partagée
  création / modification.
- **Assistant, pas page unique** : mobile-first (priorité projet), guide le
  bailleur, réduit les erreurs de saisie. L'état reste local (pas de routage
  entre étapes → pas de perte de saisie).
- **Édition courte durée dans la modification** : le bailleur peut changer le
  tarif à la nuitée, le règlement et la politique après publication — comble un
  manque du Lot B, sans nouvelle migration (les colonnes existent).

**Vérification** : domaine **221 tests** (+13 `formulaire-annonce`), api 123 ;
`turbo run typecheck lint test` 11/11 ; build web OK (`nouvelle` 10,4 kB).
Nouvelle suite E2E `m16-formulaire-annonce` ; suite complète sans régression.

**Reste du lot** : E (refonte UI/UX transversale). Voir `question.txt`.

---

## 2026-09-08 — Lot E, jalon M17 : fondations « Silent Luxury » + coquille web — `57729b5`

**Contexte** : dernier point du lot produit d'Ismaël (`question.txt`, E) — « refonte
UI/UX transversale, style moderne épuré, agir en expert UI/UX ». Arbitrages
tranchés : périmètre **maximal** (toutes les pages, web **et** mobile, admin
compris), primitives **Radix**, et une charte détaillée fournie par Ismaël —
« Silent Luxury » : monochrome + éclat, micro-bordures, ombres quasi invisibles,
glassmorphism, animations liquides (courbe `cubic-bezier(0.16, 1, 0.3, 1)`,
200–400 ms, *Fade & Slide Up* entre les pages). Le lot est découpé en jalons —
**M17** = fondations + coquille web ; **M18** parcours publics web ; **M19** espace
compte et admin web ; **M20** application mobile.

**Livré (M17)** :

- **Jetons de design** — `globals.css` : variables CSS de la charte (surfaces
  `canvas`/`surface`/`sunken`, encre adoucie jamais noire pour le texte, accents à
  usage parcimonieux — vert sauge `#15803D`, champagne `#A98B5D`, terracotta
  `#991B1B` —, rayons, ombres à 3–6 % d'opacité, glassmorphism, courbes et durées,
  `prefers-reduced-motion`). `tailwind.config.ts` mappe le tout et ajoute les
  familles d'animation. `tailwindcss-animate` branché.
- **Typographie** — police **Inter** via `next/font` (auto-hébergée, `--font-sans`),
  titres en graisse 500 et `tracking-tight`, chiffres clés tabulaires en 600/700.
- **Système d'animation** — `lib/motion.tsx` : `MotionProvider` (LazyMotion, respect
  de `prefers-reduced-motion`), variantes partagées (`fadeSlideUp`, `stagger`),
  composant `Reveal` (apparition au défilement). `app/template.tsx` : transition de
  page *Fade & Slide Up* à chaque navigation.
- **Primitives** — `components/ui/` (ex-`ui.tsx`, devenu un dossier avec barrel :
  imports `@/components/ui` inchangés). Refonte `Button` (`cva`, variantes
  `primary`/`secondary`/`brand`/`ghost`/`danger`/`link`, micro-interactions
  élévation + `scale`), `Input`/`Textarea`, `Select`, `Field`/`Label`, `Card`,
  `Badge`, `Alert` (avec icône). Nouvelles : `Skeleton`/`SkeletonText`, `Spinner`,
  `Container` (largeur unifiée), `PageHeader`, `Separator`, `Stat`. **Composants
  Radix** stylés à la charte : `Sheet` (panneau latéral glass), `Dialog`,
  `DropdownMenu`, `Tabs`, `Tooltip`, `Accordion`.
- **Coquille** — `SiteHeader` refait : barre **glassmorphism** collante, nav
  publique condensée (6 liens), espace connecté = icônes Messages/Notifications à
  pastille + menu déroulant Radix regroupant tous les liens de compte (14 liens
  épars → 1 menu), **menu mobile** = `Sheet` Radix (burger) — la nav ne déborde
  plus sous 1024 px. `SiteFooter` créé (explorer / confiance / compte + mentions).
  `layout.tsx` : flex colonne pleine hauteur, header + contenu + footer.
- **États transverses** — `app/loading.tsx`, `app/not-found.tsx`, `app/error.tsx`
  à la charte ; `RequireAuth` passe au `Spinner`.
- **Page d'accueil** refaite comme implémentation de référence de la charte : hero
  éditorial, « Comment ça marche » (3 étapes, icônes `lucide`), assistant budget +
  biens types. Fin du bandeau « MVP en construction ».

**Dépendances ajoutées (web)** : `framer-motion`, `@radix-ui/react-*` (dialog,
dropdown-menu, tabs, tooltip, popover, accordion, slot, label, visually-hidden),
`class-variance-authority`, `clsx` + `tailwind-merge` (`cn` durci), `lucide-react`,
`tailwindcss-animate`.

**Compatibilité** : le jeton `brand` est conservé (revaleur = vert sauge) pour que
les ~56 pages non encore migrées continuent de compiler et de tourner ; elles
passent au nouveau langage en M18/M19.

**Vérification** : `typecheck` + `lint` + `build` web OK (44/44 pages, JS partagé
103 kB — `framer-motion` en `LazyMotion`). Test de rendu local sur `/`, `/annonces`,
`/connexion`, `/compte`. Suite E2E (black-box HTTP) non impactée.

**Suite** : M18 — parcours publics web (annonces, fiche, auth, assistant budget,
baromètre, dépôt, services, tarifs, aide).

## 2026-09-08 — Lot E, jalon M18 : parcours publics web à la charte « Silent Luxury » — `949eba5`

**Contexte** : 2ᵉ des 4 jalons du Lot E. Après les fondations (M17), on applique
la charte à toutes les pages accessibles sans compte — celles qui portent la
première impression et la conversion.

**Pages migrées** (mise en page `Container` + `PageHeader`, jetons de la charte,
plus de couleurs `slate`/`emerald`/`amber` en dur) :

- **Annonces** (`/annonces`) — onglets Location/Vente en pastille `bg-sunken`,
  bloc de filtres en carte `surface`, grille de résultats, squelettes de
  chargement (`Skeleton`) au lieu du texte « Chargement… », pagination en boutons
  `secondary`.
- **Fiche annonce** (`/annonces/[id]`) — galerie (vignette active en anneau
  `ink`), cartes caractéristiques / localisation / règlement séjour / prix /
  vérification / propriétaire / signalement toutes en `Card` + `CardTitle`,
  montants en chiffres tabulaires, encarts d'avertissement en `Alert`,
  panneaux d'action (séquestre, réservation courte durée, contact bailleur) en
  boutons `brand`. Chargement au `Spinner`. Mention « messagerie au prochain
  jalon » (obsolète depuis M7) corrigée.
- **Assistant budget** (`/assistant-budget`) — formulaire en carte, conseil de
  solvabilité en `Card` avec chiffres clés, résultats « dans le budget » / « ± 10 % ».
- **Baromètre** (`/barometre`) — onglets en pastille, **tableaux épurés** (pas de
  filet vertical, séparateurs horizontaux à 5 %, en-têtes `faint` en petites
  capitales espacées, colonnes de montants tabulaires alignées à droite).
- **Connexion / Inscription / Mot de passe oublié / Réinitialisation** — gabarit
  commun (surtitre + titre éditorial + carte), sélecteur de rôle et de canal SMS/
  e-mail en boutons segmentés à la charte, champ OTP en chiffres espacés, CTA
  `brand` pleine largeur. Suppression d'un `<a>` enveloppant un `<button>`
  (HTML invalide) au profit de `Button asChild`.
- **Services** (`/services`, `/services/demande`) — bascule Déménagement/Ménage en
  pastille, cartes d'offres, panneau d'estimation revu (fond `brand-light`),
  `<textarea>` brut remplacé par la primitive `Textarea`.
- **Tarifs** (`/tarifs`) — tableaux de commission / boosts épurés.
- **Transparence** (`/transparence`) — grille de `Stat` en mosaïque à filets
  quasi invisibles.
- **Centre d'aide** (`/aide`, `/aide/[slug]`, `/aide/contact`) — liste d'articles
  en cartes interactives (micro-élévation au survol), rendu Markdown reharmonisé
  (titres légers, listes à puces `faint`), page contact avec accès rapides
  WhatsApp/téléphone/e-mail en pastilles.
- **Notifications** (`/notifications`) — liste à la charte, non-lus en `brand-light`.

**Composants partagés** : `ListingCard` (carte `surface`, zoom photo subtil au
survol, badges en pastille, prix tabulaire), `Markdown`, `service-estimateur`
(cases à cocher, aperçu d'estimation), `carte-apercu` (repli de chargement,
épingle de carte au vert de la charte).

**Outillage** : `tests/e2e/run.sh` — le ré-ensemencement entre suites passe
désormais par le conteneur `api` (`tsx prisma/seed.ts`), qui a toujours le bon
`DATABASE_URL` et l'accès réseau à postgres ; repli sur le script pnpm de l'hôte.
Corrige un ré-ensemencement silencieusement inopérant selon l'environnement de
l'hôte (erreurs redirigées vers `/dev/null`), qui laissait les suites se polluer
mutuellement et faisait échouer `m6`/`m7` en fin de course de façon non
déterministe.

**Vérification** : `typecheck` + `lint` (« No ESLint warnings or errors ») +
`build` web OK (44/44 pages, JS partagé 103 kB inchangé) ; `turbo run typecheck
lint test` 11/11 (api 123 tests) ; image web reconstruite, conteneur sain ;
**suite E2E complète 11/11** (`m7-chat` 33/33 sur seed propre).

**Suite** : M19 — espace compte + admin web (tableau de bord asymétrique,
tableaux épurés, 10 écrans d'administration).

---

## 2026-09-09 — Lot E, jalon M19 : espace compte + administration web à la charte « Silent Luxury » — `4dedf8b`

**Contexte** : 3ᵉ des 4 jalons du Lot E. Après les fondations (M17) et les
parcours publics (M18), refonte de **toutes les pages authentifiées** — les
~25 écrans de l'espace compte et les 10 écrans d'administration — selon la même
charte. Axe UX prioritaire du jalon : **remplacer la navigation de compte
enfouie dans un menu déroulant du header par un rail persistant** (bureau) /
une barre défilante en tête (mobile), pour « optimiser les flux » comme demandé.

**Coquilles (nouveau)** :

- [apps/web/src/app/compte/layout.tsx](../apps/web/src/app/compte/layout.tsx) —
  disposition asymétrique : rail de navigation à gauche
  (`lg:grid-cols-[212px_minmax(0,1fr)]`), colonne de contenu à droite. Le fil de
  discussion plein écran (`/compte/messages/[id]`) sort du rail et garde sa
  hauteur propre.
- [apps/web/src/components/compte-nav.tsx](../apps/web/src/components/compte-nav.tsx)
  — rail groupé (« suivi » / « paramètres »), items filtrés par rôle
  (propriétaire/gestionnaire, admin) ; barre de pastilles défilante sur mobile.
- [apps/web/src/app/admin/layout.tsx](../apps/web/src/app/admin/layout.tsx) +
  `admin-nav.tsx` réécrit en rail latéral (fini l'onglet `border-b` `slate`).
  Les pages d'admin ne portent plus leur propre `<h1>Administration</h1>` ni
  `<AdminNav />` : la coquille s'en charge.

**Primitives ajoutées** (`components/ui/`) :

- `Table` / `THead` / `TBody` / `TR` / `TH` / `TD` — tableau « Silent Luxury »
  packagé : aucun filet vertical, séparateurs horizontaux à 5 %, en-têtes
  `faint` en petites capitales espacées, `TH`/`TD` `numeric` pour les colonnes
  de montants (`tabular` + alignement à droite), conteneur `overflow-x-auto`.
- `EmptyState` — état vide sobre (cadre pointillé discret, message posé, action
  facultative), pour homogénéiser la douzaine de « Vous n'avez rien ici ».

**Espace compte** — tableau de bord repensé (identité + statut KYC mis en avant,
mosaïque d'accès rapides), profil / mot de passe / vérification KYC / score
(jauge aux couleurs de la charte) / agence, séquestres location & vente (lignes
de montants tabulaires, tableau des paiements en primitive `Table`), messagerie
(liste + fil : bulles `bg-brand` / `bg-sunken`, entrée à fond `sunken`),
réservations, reçus (reçu imprimable en `Table`), services, recherches & alertes,
annonces (liste + promotion + **formulaire de dépôt** et **modification**).

**Administration** — tableau de bord en mosaïque de `Stat` (cellules d'alerte en
`critical-wash`), modération KYC / agences / annonces (listes en carte,
panneaux d'examen), séquestres & litiges (intégrité du grand livre, arbitrage,
acte notarié), support (liste + panneau, notes internes en `premium-wash`),
services (demandes + prestataires, pastilles de communes), packs vente, tarifs,
reçus.

**Composants partagés migrés** : `prix-suggere` (verdicts recolorés :
`brand`/`premium`/`critical`), `mediation-panel` (bulles, `Textarea`),
`formulaire-annonce` (pas-à-pas en pastilles, cases à cocher, `Textarea`,
récapitulatif `sunken`), `carte-position` (+ épingle au vert de la charte).

**Détails** : plus aucun `<textarea>` brut ni case à cocher non stylée dans
l'espace authentifié ; états de chargement uniformisés en `Spinner` centré ;
liens `Link` enveloppant un `Button` convertis en `Button asChild`.

**Vérification** : `typecheck` + `lint` (« No ESLint warnings or errors ») +
`build` web OK (44/44 pages, JS partagé 103 kB inchangé — les coquilles sont des
layouts, pas des routes) ; `turbo run typecheck lint test` 11/11 (api 123 tests) ;
image web reconstruite, conteneur sain, les 23 routes compte/admin répondent 200 ;
**suite E2E complète 11/11**.

**Suite** : M20 — application mobile Expo à la charte.

---

## 2026-09-10 — Lot E, jalon M20 : application mobile Expo à la charte « Silent Luxury » — `770ddb8`

Dernier des quatre jalons du Lot E. Après le web (M17 fondations, M18 parcours
publics, M19 espace authentifié), la charte est portée sur **toute
l'application mobile** (`apps/mobile`) : les 13 écrans, les primitives, la
coquille de navigation. Aucune logique métier touchée — seule la présentation
change. Périmètre : `apps/mobile/**` + `pnpm-lock.yaml`.

**Dépendances ajoutées** : `expo-blur` (barre d'onglets translucide),
`@expo-google-fonts/inter` + `expo-splash-screen` (police Inter chargée au
démarrage, écran de démarrage tenu tant qu'elle n'est pas prête, repli police
système si le chargement échoue).

**Fondations** :

- [apps/mobile/src/theme.ts](../apps/mobile/src/theme.ts) — jetons réalignés sur
  `apps/web/src/app/globals.css` : surfaces `canvas` `#F9F9FB` / `surface` /
  `sunken`, filet à ~7–8 %, encre `#14161B`, éclats ≤ 5 % (vert sauge `#15803D`
  = validation, champagne `#A98B5D` = premium, terracotta `#991B1B` = litige,
  ambre `#B7791F` = Mobile Money). Rayons portés à 10 / 14 / 18. Objet `fonts`
  (les polices Google nommées ne réagissent pas à `fontWeight` : on référence
  explicitement `Inter_400Regular` … `Inter_700Bold`). Ombre de carte « quasi
  invisible » (`cardShadow`). Les anciennes clés de jetons sont conservées : les
  écrans qui n'utilisaient que des jetons se mettent à jour tout seuls.
- [apps/mobile/app/_layout.tsx](../apps/mobile/app/_layout.tsx) — `useFonts` +
  `SplashScreen` ; en-têtes `Stack` à la charte (fond `canvas`, sans ombre,
  titre Inter serré, retour minimal, `animation: slide_from_right`). Le
  `Stack` natif (`react-native-screens`) fournit déjà le glissé latéral iOS et
  le swipe-back — pas de dépendance de transition ajoutée.
- [apps/mobile/app/(tabs)/_layout.tsx](../apps/mobile/app/(tabs)/_layout.tsx) —
  **barre d'onglets translucide** : `position: absolute` + `tabBarBackground`
  = `BlurView` `expo-blur` (iOS ; surface opaque sur Android où le flou système
  est moins fiable), filet supérieur à 7 %, teinte active = encre (plus vert
  criard), libellés Inter. Les écrans d'onglet réservent la hauteur de la barre
  en bas de leur liste défilante via `src/lib/tab-bar.ts` (`useTabBarInset`,
  marge de sécurité comprise).

**Primitives** ([src/components/ui.tsx](../apps/mobile/src/components/ui.tsx)) —
réécriture complète : `PageHeader` (filet supérieur en petites capitales
espacées + titre serré, API identique au web), `DataRow` (ligne clé/valeur
tabulaire, séparateur discret pour les totaux — remplace les helpers `Row`
locaux dupliqués dans 3 écrans), `Segmented` (sélecteur segmenté, conteneur
`sunken` + option active sur surface claire), `Pill` (pastille sélectionnable,
active = encre), `Input` avec état focus (fond `sunken` → `surface` + anneau
vert), `Card` optionnellement pressable, `EmptyState` (cadre pointillé),
`Button` (`primary`/`brand` = vert sauge, `dark` = encre, `secondary` =
`sunken`, `ghost`, `danger` = terracotta). Toutes les familles Inter câblées
explicitement.

**Écrans migrés** — recherche (assistant budget : `PageHeader`, `Segmented`
transaction, `Pill` communes), détail annonce (galerie arrondie, récap en
`DataRow`), mes séquestres + détail (ventilation tabulaire, pastilles opérateurs
Mobile Money, financer / confirmer / litige), réservations courte durée + détail
(devis, décision hôte, paiement, annulation, litige), messagerie (liste + fil :
bulles `brand` / `sunken`, composeur à fond `sunken`), fil d'alertes (pastille
« non lu »), compte, connexion / inscription / mot de passe oublié (modales,
`PageHeader` par étape), 404, `AuthGate`, `ListingCard` (carte arrondie, ombre
légère, badge « ★ En avant » en champagne).

**Vérification** : `tsc --noEmit` OK · `eslint app src` — 0 avertissement ·
`expo-doctor` 18/18 · `expo export --platform android` OK (bundle Hermes 3,67 Mo,
4 graisses Inter embarquées) · `turbo run typecheck lint test` 11/11 (api 123
tests, web `lint` « No ESLint warnings or errors »). **Pas lancé sur
simulateur / appareil** (indisponible dans l'environnement de dev, comme en
M12). Docker non reconstruit et E2E non rejouée : M20 ne modifie aucun code
API / web / domaine exécuté (précédent M12).

**Lot E terminé.** La charte « Silent Luxury » couvre désormais l'intégralité
des surfaces produit — web public, web authentifié, administration, application
mobile.

---

## 2026-09-10 — Jalon M21 : versements sortants CinetPay (API Transfer) — `70fef70`

**Contexte** : le flux financier n'était bouclé qu'à moitié. Les encaissements
Mobile Money étaient réels (`CinetPayProvider` → page hébergée + `/v2/payment/check`
faisant foi), mais `initiate({ payout: true })` levait un `NotImplementedException` :
avec `PAYMENT_PROVIDER=cinetpay`, aucune libération (bailleur / vendeur / hôte) ni
aucun remboursement ne pouvait être versé. Seul le simulateur savait « payer ».

**Livré** :

- **`CinetPayTransferClient`** — client de l'API *Transfer* de CinetPay (hôte
  distinct, `CINETPAY_TRANSFER_BASE_URL`) : `auth` (jeton de session ~5 min, mis
  en cache), `ensureContact` (idempotent, best-effort), `send` (idempotent sur
  `client_transaction_id` = notre `Payment.id` ; un doublon `724` est traité
  comme « déjà soumis »), `check` (`/v1/transfer/check/money` — **statut faisant
  foi**), `balance` (diagnostic admin). `mapTransferStatus` normalise
  `VAL`/`REJEC`/`NO_SERVICE`/… ; `splitPhoneCI` sépare indicatif et numéro.
- **`CinetPayProvider.initiate({ payout: true })`** ne fait plus d'appel réseau :
  il rend seulement la référence de rapprochement (= `Payment.id`), comme le
  simulateur. La machine à états avance immédiatement ; l'exécution réelle est
  asynchrone.
- **`CinetPayTransferSweepService`** — pendant sortant de `SimulatorSweepService`,
  actif seulement si `PAYMENT_PROVIDER=cinetpay`. À chaque tour (5 s) : reprend
  les `Payment` de versement `EN_ATTENTE`, interroge `check/money` ; si CinetPay
  ne connaît pas encore la transaction → `ensureContact` + `send` ; sur statut
  terminal → réinjecte le résultat dans `PaymentWebhookService`. Au-delà de
  `CINETPAY_TRANSFER_MAX_ATTEMPTS` envois infructueux (ou montant < 200 FCFA), le
  versement est **gelé en `ECHOUE`** — file de régularisation admin. Le suivi
  (tentatives, lot, dernière erreur) est stocké dans `Payment.rawWebhook`, sans
  migration.
- **`PaymentWebhookService.ingestPayoutOutcome(payload, reason?)`** — point
  d'entrée des résultats de virements : pas de signature à vérifier (le
  `check/money` fait foi), on réutilise déduplication + idempotence + routage.
- **Gestion de l'échec (nouveau)** : `dispatch` route désormais un
  `payment.failed` de versement vers **`onPayoutFailed`** (ajouté aux 3 services :
  location, vente, séjour) au lieu d'appeler toujours `onPayoutConfirmed`.
  `onPayoutFailed` passe le `Payment` en `ECHOUE` + motif, audite, notifie les
  admins (`ADMIN_VERSEMENT_ECHEC`) — **sans toucher au grand livre ni à l'état du
  séquestre** : les fonds restent dus, c'est un incident d'exploitation.
- **Supervision & régularisation admin** (`/admin/escrow`) :
  `GET /versements` (file des versements `EN_ATTENTE` / `ECHOUE`, tous flux
  confondus), `POST /versements/:id/relancer` (numéro / opérateur corrigeables →
  remise en `EN_ATTENTE`, le balayage retente), `GET /solde-cinetpay`. Section
  **« Versements sortants »** ajoutée à *Administration › Séquestres & litiges*
  (web).
- **Durcissement production** : `CINETPAY_TRANSFER_PASSWORD` devient requis quand
  `PAYMENT_PROVIDER=cinetpay` (sans lui, aucun versement possible). Nouvelles
  clés : `CINETPAY_TRANSFER_BASE_URL`, `CINETPAY_TRANSFER_PASSWORD`,
  `CINETPAY_TRANSFER_SWEEP_ENABLED`, `CINETPAY_TRANSFER_MAX_ATTEMPTS`.
- **Simulateur** : `SimulatorProvider.issue` fait maintenant échouer aussi un
  **versement** dont le numéro bénéficiaire se termine par `9999` (pendant du
  suffixe `0000` côté encaissement) — couvre `onPayoutFailed` + la relance admin
  sans PSP réel.

**Choix** :

- **`check/money` fait foi**, pas de webhook Transfer — cohérent avec
  l'encaissement (`/v2/payment/check`) et avec la recommandation CinetPay.
- **`initiate` sans réseau pour les versements** : un appel réseau avant la
  `$transaction` de libération aurait pu faire échouer une transition d'état pour
  une raison purement PSP. Le versement est un effet asynchrone, comme avec le
  simulateur — la transition et le grand livre priment.
- **Relance manuelle par l'admin**, pas de reprise automatique avec back-off :
  un versement en échec traduit presque toujours un problème à corriger (float,
  numéro), pas une erreur transitoire.
- Endpoints / champs de l'API Transfer suivis d'après la doc publique CinetPay,
  **à confirmer en bac à sable** — même posture que l'adaptateur d'encaissement
  et les fournisseurs SMS/e-mail.

**Connu / suite** : quand le bénéficiaire n'a aucun compte Mobile Money vérifié,
aucun `Payment` n'est créé (comportement inchangé) — le mouvement au grand livre
et la transition ont lieu, un avertissement est journalisé. Rendre ce cas visible
dans la file de régularisation est un correctif court, distinct du branchement
CinetPay.

**Vérification** : `turbo run typecheck lint test` 11/11 (api **131** tests, +8 :
`CinetPayTransferClient` — cache du jeton, doublon `724`, `check` unknown /
VAL / REJEC ; `mapTransferStatus` / `splitPhoneCI` ; `CinetPayProvider` versement
sans réseau ; `PaymentWebhookService` — échec de versement → `onPayoutFailed`,
`ingestPayoutOutcome` avec motif ; `simulator.provider` — suffixe `9999` ;
`env.schema` — `CINETPAY_TRANSFER_PASSWORD` requis). E2E : script
`tests/e2e/m21-versements.sh` ajouté (échec du virement …9999 → `ECHOUE` → grand
livre inchangé → relance admin numéro corrigé → `CONFIRME`) et inséré dans la
suite verte ; **non rejoué** ici (Docker indisponible dans l'environnement de
dev, comme M20). *(Rejoué et complété au jalon M22.)*

## 2026-09-10 — Jalon M22 : durcissement — versement sans compte Mobile Money visible + E2E m2/m3/m4a réparés — `42d3108`

Jalon de consolidation, deux volets, pas de nouvelle surface produit.

### Volet 1 — Versement sans compte Mobile Money : rendre visible et régularisable

**Problème.** Aux points de libération (avance bailleur, part bailleur en
arbitrage, net vendeur, versement hôte ×3 en courte durée), si le bénéficiaire
n'a **aucun** compte Mobile Money enregistré, le grand livre crédite bien son
compte interne mais **aucun `Payment` n'était créé** — le virement dû
n'apparaissait ni dans `GET /admin/escrow/versements`, ni dans la relance ; seul
un `logger.warn` en gardait trace. (Suite annoncée au jalon M21.)

- **`payments/payout-record.ts`** (module pur) — `donneesVersement(args)`
  construit les données d'un `Payment` de versement quelle que soit la
  disponibilité des coordonnées : bénéficiaire connu → `EN_ATTENTE` ; bénéficiaire
  sans compte → **`ECHOUE` d'emblée** avec `failureReason` explicite
  (`MOTIF_VERSEMENT_SANS_COMPTE_MM`), coordonnées `null`.
- Les **6 points de création** de versement (`EscrowService.confirmEntree` +
  `arbitrer`, `SaleEscrowService.marquerActeNotarie`,
  `ShortStayEscrowService` × annulation / arbitrage / libération + 24 h) créent
  désormais le `Payment` **inconditionnellement** via ce helper.
- Bénéficiaire manquant → à la place du `warn` : `audit.record` (action
  `*_VERSEMENT_SANS_COMPTE_MM`) + `notifyAdmins('ADMIN_VERSEMENT_ECHEC')`, comme
  pour un échec PSP. Le grand livre et l'état du séquestre **ne bougent pas** :
  les fonds restent dus.
- **`relancerVersement`** : refuse (`400`) si, après application de l'`override`,
  l'opérateur **ou** le numéro reste absent. L'admin régularise en saisissant les
  deux → `EN_ATTENTE` (+ `providerRef` = id du paiement, comme l'aurait fait
  `provider.initiate`) → le balayage (CinetPay Transfer ou simulateur) exécute le
  virement.
- Web `/admin/sequestres` : le formulaire de régularisation gagne un `<select>`
  opérateur (il ne corrigeait que le numéro).

### Volet 2 — Suite E2E m2 / m3 / m4a réparée (clôt C7)

Désynchronisées depuis l'élargissement du schéma d'annonce au jalon M4. `m2` et
`m3` : ajout de `transactionType` aux charges utiles `POST /listings`, comptes du
seed (8 annonces publiées) et bornes d'assistant budget réalignés. `m4a` : **rien
à changer** (déjà écrite pour M4), simplement réintégrée. `tests/e2e/run.sh` : la
liste `STALE` disparaît, les 14 scripts sont dans le run par défaut. Bug latent
de `m21-versements.sh` corrigé au passage (`count(*)` → `SUM("amountXof")` sur le
contrôle du grand livre) et scénario « bénéficiaire sans compte Mobile Money »
ajouté au script.

**Vérification.** `turbo run typecheck lint test` 11/11 (api **137** tests, +3 :
`payout-record` — les deux branches + unicité de `providerRef`). Suite E2E
complète rejouée contre `docker compose` : **14/14 scripts verts**
(`bash tests/e2e/run.sh`). Migrations inchangées (aucune colonne ajoutée).

## 2026-09-14 — Jalon C5 : variantes de taille des photos d'annonce + photos de démonstration réelles — `62c6cb4`

Clôture de la correction **C5** (redimensionnement, annoncé « à faire » depuis
l'audit M12), plus l'ajout de vraies photos aux 8 annonces du seed.

### Redimensionnement réel

**Problème.** Le stockage objet (MinIO/S3) ne redimensionne pas à la volée ;
chaque photo n'existait qu'en une seule taille (`LISTING_PHOTO_WIDTH`, 1600 px).
Une carte de recherche affichée à 320 px téléchargeait donc la même image
1600 px qu'un mobile sur la fiche détail — coût data significatif sur les
forfaits ivoiriens.

**Correctif.**

- `listings/photo/image.util.ts` — `processListingPhoto` produit désormais
  **trois variantes** WebP filigranées par photo (`thumb` ~480 px, `medium`
  ~900 px, `full` ~1600 px, largeurs réglables via `LISTING_PHOTO_THUMB_WIDTH` /
  `_MEDIUM_WIDTH` / `_WIDTH`), toutes dérivées d'une même image orientée
  (EXIF) et d'un même hash perceptuel (invariant à la taille de sortie).
- `StorageService.watermarkKey(listingId, photoId, variant)` — clés
  prévisibles `<photoId>-thumb.webp` / `-medium.webp` / `-full.webp`.
  `PhotoWorker` écrit les trois objets et remplit `ListingPhoto.thumbnailKey` /
  `mediumKey` (nouveaux, migration `20260914090000_c5_photo_variantes`) en plus
  de `watermarkedKey` (toujours la variante `full`).
- **Aucun changement de contrat API** : `photoUrl` / `photos[].url` pointent
  toujours vers la variante `full`, exactement comme avant. C'est
  `apps/web/src/lib/image-loader.ts` — le point d'entrée unique anticipé lors du
  correctif partiel — qui choisit : quand `next/image` lui demande une largeur
  précise pour son `srcset`, il réécrit le suffixe `-full.webp` vers
  `-thumb`/`-medium` si la largeur demandée est plus petite. Une clé historique
  (sans suffixe, photo traitée avant ce jalon) est servie telle quelle. Résultat
  mesuré : une carte de recherche (320 px) télécharge ~14 Ko au lieu de ~45 Ko.

### Photos de démonstration réelles

Les 8 annonces du seed n'avaient **aucune photo** (créées par écriture Prisma
directe, hors du parcours `POST /listings`). Ajout d'une vraie photo par
annonce, déposée et traitée par le **pipeline réel** (pas une URL fabriquée) :
`prisma/seed-photos.helper.ts` reconstruit en direct un client S3 et une file
BullMQ (le seed est un script autonome, hors du conteneur d'injection Nest) pour
déposer le fichier, créer le `ListingPhoto` et pousser le job de filigranage —
le worker qui tourne dans l'API le traite ensuite normalement (3 variantes).
Photos réelles sous licence Creative Commons (attribution, EXIF/GPS retirés au
retraitement) — voir `prisma/seed-photos/CREDITS.md` pour la provenance de
chacune ; elles n'illustrent aucune adresse réelle, seul le jeu de données de
démonstration est fictif.

**Vérification.** `turbo run typecheck lint test` 11/11 (api **138** tests, +1 :
variantes de `processListingPhoto`). Rejoué contre `docker compose` : les 8
photos de démo traitées (3 variantes chacune, tailles vérifiées 1024→900→480 px
sur la source la plus large, aucune `processingError`) ; suite E2E complète.

---

## 2026-09-14 — Jalon C8 : alignement `typescript` / `@types/react` sur Expo SDK 54 — `4454537`

**Contexte.** Dernier constat ouvert de l'audit M12 : `apps/mobile` (Expo SDK
54) attend `typescript ~5.9.2` et `@types/react ~19.1.10`, mais le monorepo
était figé sur `typescript 5.6.3`, avec `@types/react`/`@types/react-dom`
unifiés à `19.2.x` (version de `web`) via `pnpm.overrides` — accepté
temporairement en attendant une « prochaine montée de version ».

**`typescript` monté à `^5.9.2`** partout (racine, `api`, `web`, `domain`,
`~5.9.2` pour `mobile`) — exactement ce que recommande le template officiel
`expo-template-blank-typescript@54.0.48` pour le SDK 54 installé ici. Retiré
de `expo.install.exclude` : plus aucun avis dessus.

**`@types/react` : la désunification par paquet a été essayée puis
abandonnée — avec de bonnes raisons.** En assouplissant les plages (`web` en
`^19.2.0`, `mobile` en `~19.1.10`, sans override), `pnpm` déduplique quand les
plages se recoupent ; mais plusieurs paquets consommés à la fois par `web` et
par `mobile` (Radix UI, embarqué par `expo-router` pour son support web)
déclarent leur peer `@types/react` en `"*"`. `pnpm` n'a alors aucune garantie
de faire correspondre l'instance choisie au paquet qui l'a demandé : les deux
`@types/react` du store se sont mélangés, et les composants Radix de `web` se
sont retrouvés résolus contre la version « mobile » — cassant le typecheck de
`web` sur une soixantaine de fichiers (`TS2742`). Conclusion : le
`pnpm.overrides` unique n'était pas un pis-aller mais la bonne réponse à une
contrainte réelle de pnpm + peer deps `"*"` ; conservé, simplement monté à la
dernière version publiée (`19.3.0`). `expo.install.exclude` garde ces deux
entrées — Expo recommandera toujours `~19.1.x` pour son `react@19.1.0`
embarqué, avis attendu sans conséquence sur `tsc`.

**Effet de bord découvert en vérifiant.** `pnpm security:audit` a fait
apparaître 4 avis de production sans lien avec C8, publiés entre-temps :
`multer` (3 DoS, corrigés à partir de `2.4.0`) et `js-yaml` (`maxTotalMergeKeys`,
corrigé à partir de `4.3.2`). Les deux paquets avaient déjà un `pnpm.overrides`
ciblé pour d'anciens avis (`multer@<2.2.0`, absence d'override sur `js-yaml`
mais deux avis déjà couverts par `security/audit-allowlist.json`) ; les seuils
ont simplement été montés (`multer@<2.4.0` → `>=2.4.0`, ajout
`js-yaml@<4.3.2` → `>=4.3.2`).

**Vérification.** `turbo run typecheck lint test` 11/11 (api 138 tests,
inchangé). `expo-doctor` 18/18. `expo install --check` : plus aucun avis hors
`@types/react`/`@types/react-dom` (attendu, cf. ci-dessus). `expo export
--platform web` réussi. `docker compose up -d --build` puis suite E2E
complète rejouées après la mise à jour du lockfile. `pnpm security:audit` :
0 vulnérabilité de production non couverte. Clôt **C8** — plus aucun point
ouvert dans `docs/CORRECTIONS-A-FAIRE.md` en dehors des « reste » non
bloquants déjà notés sur C7 et C5.

---

## 2026-09-14 — Jalon M23 : vidéo de visite par annonce — `7b7721e`

**Contexte.** Confirmation qu'une annonce accepte déjà plusieurs photos (3 à
12, `LISTING_PHOTO_MIN`/`MAX`, en place depuis M2) — pas un point ouvert.
Demande d'Ismaël : ajouter la possibilité de joindre une **vidéo de visite**
au dépôt d'annonce, avec la même exigence anti-fraude que les photos
(filigrane, pas d'original exposé publiquement).

**Choix de portée** (tranchés avec Ismaël avant le code) : **une seule** vidéo
par annonce (facultative, comme la plupart des sites immobiliers) ; **avec
filigrane vidéo** (ré-encodage ffmpeg complet), pas une simple republication
telle quelle.

**Pipeline vidéo** (`apps/api/src/listings/video/`), miroir du pipeline
photo (`photo/`) :

- `video.util.ts` (`processListingVideo`) — sonde la vidéo (`ffprobe-static`),
  rejette au-delà de `LISTING_VIDEO_MAX_DURATION_SECONDS` (180 s) ; plafonne
  la largeur à `LISTING_VIDEO_WIDTH` (1280 px, jamais d'agrandissement) ;
  génère le filigrane en réutilisant **le même motif SVG diagonal** que les
  photos (`watermarkSvg`, exporté d'`image.util.ts`) rendu en PNG puis
  superposé sur toute la durée via un filtre `overlay` ffmpeg ; ré-encode en
  H.264/AAC avec démarrage rapide (`faststart`) ; extrait une vignette à 10 %
  de la durée et la filigrane avec la même logique que les photos (`sharp`).
  Binaires `ffmpeg-static`/`ffprobe-static` — statiquement liés, vérifiés
  fonctionnels aussi bien sous Windows (dev) que sous Alpine/musl (image
  Docker `node:22-alpine`, sans paquet système à ajouter).
- `video.queue.ts` / `video.worker.ts` — file BullMQ dédiée
  (`listing-video-watermark`), concurrence volontairement basse
  (`VIDEO_WORKER_CONCURRENCY=1`, ré-encodage coûteux en CPU), verrou de job
  étendu (10 min).
- Prisma : nouveau modèle `ListingVideo` (relation 1:1 optionnelle sur
  `Listing`, migration `20260914115113_m23_video_annonce`) — `storageKey`
  (original privé), `watermarkedKey`/`posterKey` (public, une fois traité),
  `durationSeconds`, `processedAt`/`processingError`.
- `uploads/sign` : nouveau `purpose` `LISTING_VIDEO` (préfixe privé distinct
  `annonces-video/`), types acceptés `video/mp4|quicktime|webm`, plafond de
  taille propre (`UPLOAD_VIDEO_MAX_MB=200`, contre 10 Mo pour les photos/pièces).
  Un échec de traitement vidéo (durée dépassée, fichier corrompu) reste
  **non bloquant** pour la publication de l'annonce — contrairement aux
  photos, la vidéo n'a jamais été obligatoire.
- `@monbail/domain` : `video` en entrée facultative de `createListingSchema` ;
  `listingVideoSchema` (`url`/`posterUrl`/`durationSeconds`/`pretPourAffichage`)
  en sortie de `Listing.video` ; `aVideo` (booléen) sur `ListingSummary` pour
  le badge carte ; `videoOriginale` sur la vue de modération admin (même
  traitement que `photosOriginales` — revue anti-fraude sur l'original avant
  filigranage).

**Web** — `formulaire-annonce.tsx` : champ de dépôt facultatif dans l'étape
photos, récapitulatif mis à jour ; `annonces/[id]/page.tsx` : lecteur
`<video>` natif (vignette en `poster`) sous la galerie photo ; `listing-card.tsx` :
badge « ▶ Vidéo » sur les cartes de recherche (`aVideo`) ; `admin/annonces/page.tsx` :
lecteur de la vidéo **originale** pour la revue de modération, à côté des
photos originales.

**Mobile** — lecture seule (le dépôt d'annonce reste un parcours web, comme
les autres formulaires lourds) : `expo-video` (`~3.0.16`, version alignée SDK
54 via `expo install`), lecteur natif sous la galerie photo de l'écran
annonce.

**Vérification.** `turbo run typecheck lint test` 11/11 (api **141** tests,
+3 : `video.util.test.ts`, vidéos de test synthétiques générées à la volée
via `ffmpeg` `lavfi`, aucune fixture binaire committée). `expo-doctor` 18/18,
`expo export --platform web` OK côté mobile. `pnpm security:audit` : aucune
vulnérabilité nouvelle. Vérifié **en conditions réelles** contre
`docker compose` : binaires ffmpeg confirmés fonctionnels sur Alpine/musl,
upload signé → traitement par le worker → vidéo + vignette servies
publiquement (H.264/AAC 1280×720, `faststart` confirmé par `ffprobe`),
filigrane visuel conforme au style des photos. Suite E2E étendue
(`tests/e2e/m2.sh` : upload vidéo, vérification du traitement par le worker,
durée détectée, original exposé à l'admin) — **15/15 suites vertes**.

---

## 2026-09-15 — Jalon M24 : location-vente (bail avec option d'achat) — `cb8bb00`

**Contexte.** §19.2 du cahier des charges — 4ᵉ nature de transaction, repoussée
depuis le socle, « à traiter comme un lot dédié, pas comme une variante de la
location ». Avant d'écrire une ligne de code, trois agents d'exploration ont
cartographié l'architecture existante (séquestre location/vente/courte durée,
modèle d'annonce + formulaire adaptatif M16, empreinte web/mobile), puis un
agent de revue critique a relu le code réel (`escrow.service.ts`,
`sale-escrow.service.ts`, `ledger.service.ts`, `payment-webhook.service.ts`,
`catalogue.ts`) pour valider la conception financière avant écriture. Cette
revue a débusqué plusieurs bugs certains avant qu'ils n'existent, pas de
simples risques théoriques — voir « Pièges corrigés en amont » plus bas.

**Décisions de périmètre** (tranchées avec Ismaël avant le code) :

1. **Échéancier manuel** — chaque mensualité est déclenchée par
   l'acheteur-locataire quand il est prêt à payer, pas de tâche planifiée
   récurrente. Aucun autre flux du projet n'a de paiement programmé dans le
   temps ; construire ce moteur aurait à lui seul gonflé le jalon.
2. **`Dispute`/`DisputeMessage`/`MediationService` généralisés** (clés
   étrangères nullables multi-flux) plutôt que dupliqué une 4ᵉ fois façon
   courte durée — corrige au passage le fait que `SaleEscrowState.LITIGE`
   était un état mort côté vente (jamais implémenté), sans pour autant
   re-brancher la vente ou migrer la courte durée dans ce même jalon.
3. **Web uniquement** pour le dépôt d'annonce et le séquestre — cohérent avec
   le dépôt d'annonce déjà 100 % web pour les trois types existants. Le mobile
   affiche la fiche (badge, prix, conditions d'entrée) sans nouveau parcours
   de paiement.
4. **Exclue du baromètre** pour l'instant, comme la courte durée déjà.

**Concept produit.** L'acheteur-locataire paie une mensualité (`loyerMensuel`,
colonne `Listing` réutilisée telle quelle) comme un bail classique, sécurisée
par les mêmes `avanceDemandee`/`cautionDemandee` — plafonnées par la loi
n°2019-576 comme un bail ordinaire (décision produit documentée ci-dessous,
pas une certitude juridique déduite du texte de loi). Une part disclosée de
**chaque** mensualité (`partAchatPourcentage`, nouvelle colonne, plafonnée à
70 %) est créditée vers un prix d'achat convenu (`prixConvenu`, nouvelle
colonne) au lieu d'être versée immédiatement au bailleur — ce crédit reste
détenu en séquestre. L'acheteur dispose de `dureeOptionMois` (nouvelle
colonne) pour lever l'option :

- **Option levée** : le crédit accumulé est versé au vendeur à l'acte notarié
  (mirroir de `SaleEscrowService.marquerActeNotarie()`) ; le solde
  (`prixConvenu − créditAccumulé`) est réglé **hors plateforme**, chez le
  notaire — exactement le traitement déjà appliqué au `soldeChezNotaire` de
  la vente classique.
- **Option non levée / annulée** : le crédit accumulé est **acquis au
  bailleur** (non remboursé) — convention standard du rent-to-own réel,
  compense l'immobilisation du bien pendant la période d'option. Disclosé de
  façon visible dans le formulaire de dépôt (alerte dédiée) et sur la fiche
  publique de l'annonce.

Une seule commission, prélevée mensuellement sur chaque échéance — aucun
prélèvement à l'entrée (l'avance est libérée **intégralement** au bailleur,
contrairement à la location classique qui prélève sur l'avance) ni à l'acte
notarié. Cohérent avec le principe déjà en place dans les deux flux
existants : on ne taxe que l'argent qui transite effectivement par la
plateforme.

**Machine à états** (`LocationVenteEscrowState`, nouvelle, distincte des
trois autres) :

```
INITIEE → PAIEMENT_EN_ATTENTE → FONDS_SECURISES [annonce → RESERVEE]
  → BAIL_ACTIF (confirmerEntree : avance intégrale libérée, Deposit créée
      pour la caution, annonce → LOUEE)
      → BAIL_ACTIF (échéance payée ×N, auto-boucle : crédit-achat accumulé,
          net versé au bailleur, commission prélevée)
      → OPTION_LEVEE (acheteur, avant la date limite)
          → ACTE_NOTARIE → CLOTUREE (admin : crédit-achat libéré au vendeur)
      → OPTION_EXPIREE → CLOTUREE (constat manuel après le délai : crédit
          forfaité au bailleur)
  → REMBOURSEMENT_LOCATAIRE → CLOTUREE (bien non conforme, ou annulation —
      caution encore détenue remboursée, crédit déjà accumulé forfaité)
  LITIGE (depuis FONDS_SECURISES / BAIL_ACTIF / OPTION_LEVEE) → arbitrage
      admin → BAIL_ACTIF (position du bailleur confirmée) ou
      REMBOURSEMENT_LOCATAIRE (tout ce qui reste détenu est remboursé)
```

**Pièges corrigés en amont** (repérés par l'agent de revue avant l'écriture du
code, pas en test) :

- `ListingsService.create()`/`update()` auraient forcé `loyerMensuel`/
  `avanceDemandee`/`cautionDemandee` à `null` pour une annonce
  `LOCATION_VENTE` si le booléen `isLocation` n'avait pas été élargi en
  `isLocation || isLocationVente` — bug certain, pas théorique.
- `LedgerService` était câblé en dur sur 3 colonnes de rattachement
  (`escrowId`/`saleEscrowId`/`reservationEscrowId`). Sans l'extension à une
  4ᵉ (`locationVenteEscrowId`) dans `postEntries()` **et** dans le `GROUP BY`
  de la requête SQL brute de `transactionsDesequilibrees()`, toutes les
  écritures location-vente seraient tombées dans un même groupe « tout-null »
  commun — un **faux négatif silencieux** sur le contrôle d'intégrité
  quotidien du grand livre (une anomalie individuelle aurait pu être masquée
  par une autre qui la compense dans l'autre sens).
- `PaymentWebhookService.dispatch()` ne routait par clé étrangère que pour
  `REMBOURSEMENT` — réutiliser tel quel `DEPOT_SEQUESTRE`/`LIBERATION_BAILLEUR`/
  `LIBERATION_VENDEUR` aurait fait no-op silencieusement un paiement
  location-vente (argent capturé par le PSP, séquestre bloqué sans erreur).
  Chaque `case` réutilisé a été réécrit en branchement par FK, sur le modèle
  du `case REMBOURSEMENT` déjà existant.
- Bornage anti-solde-négatif : `partAchatPourcentage` plafonné à 70 % côté
  schéma Zod, et le paiement d'une échéance échoue explicitement (pas de
  clamp silencieux) si le calcul donnerait un net bailleur ≤ 0.

**Modèle Prisma** (migration `20260914151423_m24_location_vente`) : nouveau
triptyque `LocationVenteTransaction`/`LocationVenteEvent`/
`LocationVenteEscrowState`, même forme que les trois séquestres existants ;
3 colonnes `Listing` (`prixConvenu`, `partAchatPourcentage`, `dureeOptionMois`) ;
généralisation de `Payment`/`LedgerEntry` (4ᵉ FK nullable) et de
`Deposit`/`Dispute` (`escrowId` devenu nullable, `locationVenteEscrowId`
ajouté) ; `GuaranteeFundEntry` étendu **proprement** (contrairement au trou
existant où `SaleEscrowService.marquerActeNotarie()` crée une ligne sans
rattachement traçable — non reproduit ici).

**API** — nouveau `LocationVenteEscrowService` (`apps/api/src/payments/`,
~1000 lignes, miroir de `EscrowService` pour l'entrée + `SaleEscrowService`
pour la sortie) : `open/fund/onDepositConfirmed/onDepositFailed/
confirmEntree/payerEcheance/onEcheanceConfirmee/onEcheanceEchouee/
leverOption/marquerActeNotarie/constaterOptionExpiree/annuler/ouvrirLitige/
arbitrer`. Nouveau contrôleur `/sequestre-location-vente` + routes admin
pliées dans `AdminEscrowController` (`/admin/escrow/location-vente[/acte-notarie|/arbitrer]`),
comme la vente. `MediationService` généralisé (détecte le flux d'origine par
l'id, sans changer les routes existantes). `ListingsService` : `isLocation`
élargi partout où c'est pertinent, exclusion explicite du baromètre (plutôt
qu'un `undefined` accidentel).

**Web** — `formulaire-annonce.tsx` (4ᵉ nature, bloc dédié + alerte de
disclosure) et `compte/annonces/[id]/modifier/page.tsx` (même logique,
synchronisée) ; `annonces/[id]/page.tsx` (bloc prix dédié, routage du séquestre) ;
nouvelle page `compte/sequestres/location-vente/[id]` (financer, confirmer
l'entrée, payer l'échéance, lever l'option, annuler, litige, médiation) ;
3ᵉ section sur `compte/sequestres` et `admin/sequestres` (arbitrage, acte
notarié) ; `listing-card.tsx` badge explicite (corrige au passage le
fallthrough déjà présent pour la courte durée, qui s'affichait « À louer »).

**Mobile** — badge et bloc « Conditions d'entrée »/« Option d'achat » sur la
fiche annonce, carte de recherche avec badge dédié ; aucun nouveau parcours
de paiement (décision de portée).

**Vérification.** `npx turbo run typecheck lint test --force` : 11/11 (api
**145** tests dont 3 nouveaux sur le routage webhook + 1 sur l'intégrité du
grand livre à 4 colonnes ; domaine **246** tests dont machine à états,
calculs d'échéance — y compris le cas `netProprietaire ≤ 0` refusé
explicitement —, et schéma d'annonce). `pnpm security:audit` : aucune
vulnérabilité nouvelle. Vérifié **en conditions réelles** contre
`docker compose` (image reconstruite, migration appliquée automatiquement au
démarrage, toutes les routes `/sequestre-location-vente` et
`/admin/escrow/location-vente` mappées sans erreur) : cycle complet
ouverture → financement → confirmation d'entrée → 2 échéances → option levée
→ acte notarié (admin) → clôture, avec vérification à chaque étape du grand
livre (`Σ débit = Σ crédit`) et des montants exacts au FCFA près. Nouvelle
suite E2E `tests/e2e/m24-location-vente.sh` (48 assertions : cycle nominal,
option non levée à temps, litige + arbitrage, annulation en cours de bail,
contrôle d'accès) — **48/48**, intégrée à `run.sh`. Suite complète
**16/16 suites vertes** après un `prisma migrate reset` propre.

## 2026-09-15 — Rafraîchissement en profondeur du README

**Contexte** : le bloc « État d'avancement » du `README.md` s'était constitué
par accrétion, un paragraphe ajouté à chaque jalon depuis M9 (une vingtaine
de mentions « Rappel M… » empilées dans une seule citation de ~120 lignes) —
devenu illisible en un coup d'œil, alors que c'est justement ce que ce bloc
doit permettre. Contrairement aux touches incrémentales faites à chaque
jalon (qui restent la bonne pratique en cours de route), ce rafraîchissement
change la **structure**, pas seulement le contenu.

**Changement** : remplacement de la citation unique par une section
structurée (`## État d'avancement` + sous-titres) : un résumé d'une phrase,
un tableau des 4 flux de transaction avec leur séquestre propre, six
puces thématiques (confiance, marché, paiement, monétisation, contenu
d'annonce, plateformes) au lieu de la chronologie jalon par jalon — le détail
daté reste dans `docs/RAPPORT.md`, qui est déjà le document prévu à cet effet
(§ 5 de `CLAUDE.md`) et n'a pas besoin d'être dupliqué dans le README. Ajouts
oubliés au passage : location-vente (M24) dans « Fonctionnalités cœur »,
généralisation de la médiation à ce flux, ligne de la table des routes pour
`/sequestre-location-vente` + les routes admin location-vente/versements/solde
CinetPay (absentes depuis M21/M22/M24), titre de la table de routes corrigé
(« M1 → M12 » → « M1 → M24 »). Aucune section de référence stable (stack,
installation, sécurité, modèle économique) n'a été touchée — seules l'ossature
de l'état d'avancement et les sections qu'il avait fait dériver.
