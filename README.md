# monbail

**Plateforme immobilière de particulier à particulier pour la Côte d'Ivoire.**
monbail connecte directement bailleurs et locataires, sans intermédiaire abusif, en
sécurisant la transaction et en restituant la caution. Pensée **mobile-first** pour le
marché ivoirien (l'essentiel du trafic se fait sur smartphone, en Mobile Money).

> État d'avancement : **jalon M5 — sécurité & durcissement livré**. Limitation de
> débit (Redis) globale + stricte sur `/auth/*`, verrou anti-bruteforce par compte
> et par IP, garde-fou de configuration en production, filtre d'exception global
> (aucune fuite interne, `requestId`), **session web en cookie `httpOnly` + CSRF**,
> `helmet`/HSTS/corps borné, conteneurs non-root (`no-new-privileges`, `cap_drop`),
> CI de sécurité (Semgrep, `pnpm audit`, gitleaks, Trivy) et primitives du flux
> d'argent (`WebhookVerifier`, `IdempotencyService`) prêtes pour M6. Détail :
> [docs/SECURITE.md](docs/SECURITE.md). Rappel M4 : catalogue **location et vente**
> (logements, cours communes, terrains, locaux commerciaux), **baromètre du marché**
> (`/barometre`). Rappel M3 : assistant budget (± 10 %), recherches sauvegardées +
> alertes, notifications. Rappel M2 : annonces (plafonds loi n°2019-576 pour le bail
> d'habitation), rattachement souple, photos filigranées, modération. Socle M0/M1
> (config, Prisma, Redis, auth/KYC, infra Docker) inchangé.
> Écrans web : `/annonces` (onglets location/vente), `/barometre`, `/assistant-budget`,
> `/compte/annonces*`, `/compte/recherches*`, `/notifications`.
> Suite : M6 séquestre + simulateur Mobile Money. Voir [docs/RAPPORT.md](docs/RAPPORT.md),
> [docs/CAHIER-DES-CHARGES.md](docs/CAHIER-DES-CHARGES.md),
> [docs/SECURITE.md](docs/SECURITE.md),
> [docs/ANALYSE-RISQUES.md](docs/ANALYSE-RISQUES.md),
> [docs/SOUVERAINETE-DONNEES.md](docs/SOUVERAINETE-DONNEES.md).

---

## Objectif

À Abidjan, louer un logement expose à la fraude (faux bailleurs, double location,
avance encaissée puis disparition), à des démarcheurs informels qui multiplient les
frais, et à la quasi-impossibilité de récupérer sa caution en fin de bail. Les recours
juridiques sont lents et peu utilisés.

monbail agit comme **tiers de confiance** : il vérifie les biens et les personnes,
**séquestre les fonds**, **conserve la caution** pendant toute la durée du bail,
**arbitre les litiges** et construit un **historique de fiabilité réutilisable** pour
chaque utilisateur.

## Public visé

Trois types de comptes (détail dans le [cahier des charges](docs/CAHIER-DES-CHARGES.md)) :

| Compte | Rôle |
|---|---|
| **Locataire** | Recherche, assistant budget, chat sécurisé, paiement via séquestre, paiement du loyer, restitution de caution, monbail Score. |
| **Propriétaire** (particulier) | Publication de ses biens (vérifiés), gestion locative simple, réception des fonds via séquestre. |
| **Gestionnaire / Agence agréée** | Portefeuille multi-mandats, encaissement et reversement centralisés, comptabilité, multi-agents, API. Onboarding entreprise (RCCM + agrément Ministère de la Construction). |

Marché initial : **Grand Abidjan**, logements résidentiels à louer.

## Fonctionnalités cœur

- **Authentification et KYC** — rôles Bailleur / Locataire / Gestionnaire / Admin ;
  pièce d'identité + selfie *liveness* + preuve Mobile Money ; vérification de
  propriété graduée, avec option **visite terrain** par un agent assermenté.
- **Séquestre anti-fraude** — machine à états : annonce → paiement en séquestre
  (Mobile Money) → confirmation d'entrée dans les lieux → libération de l'avance au
  bailleur **ou** remboursement du locataire.
- **Gestion de la caution** — conservée par monbail toute la durée du bail, état des
  lieux numérique contradictoire, restitution arbitrée sous 72 h.
- **Catalogue complet** — location **et** vente ; logements (studios → villas,
  maisons, cours communes), terrains / parcelles, locaux commerciaux (magasins,
  entrepôts). Plafonds loi n°2019-576 pour le seul bail d'habitation ; bail
  commercial à montants libres ; référence foncière exigée pour toute vente.
- **Assistant budget intelligent** — correspondances exactes ou approchantes (± 10 %),
  loyer soutenable calculé à partir du revenu, suggestion de colocation.
- **Baromètre du marché** — loyer et prix de vente au m² (médian / moyen) par commune
  et type de bien, agrégat recalculé chaque nuit.
- **Chat sécurisé** — messagerie temps réel (WebSocket), numéros personnels masqués,
  détection des tentatives de contournement, alertes anti-arnaque contextuelles.

## Sécurité & lutte contre la fraude

Le registre exhaustif des failles terrain (arnaques abidjanaises, rapport des
utilisateurs au numérique) et des contre-mesures traçables est dans
[docs/ANALYSE-RISQUES.md](docs/ANALYSE-RISQUES.md). Les mesures structurantes :

- **Séquestre obligatoire** pour la première transaction — l'avance n'est jamais
  versée en direct ; libération conditionnée à la confirmation d'entrée dans les lieux.
- **Caution séquestrée par monbail** — supprime l'arnaque à la caution non restituée,
  problème n°1 des locataires ivoiriens.
- **KYC fort avec preuve Mobile Money** — le compte Mobile Money est nominatif chez
  l'opérateur ; concordance exigée entre compte, pièce d'identité, titre de propriété.
  Unicité 1 personne = 1 compte.
- **Vérification de propriété graduée** — badges `Documents vérifiés`,
  `Propriété vérifiée sur place`, `Mandat agence vérifié` ; clé d'unicité d'un bien =
  point GPS + compteur CIE/SODECI (anti double location).
- **Anti-photos volées** — hachage perceptuel + *reverse image search* + photos de
  vérification prises via la caméra in-app + filigrane.
- **Réseau d'agents vérificateurs salariés** — affectation aléatoire, double contrôle
  sur échantillon, séparation vérificateur/valideur (anti-corruption).
- **Chat anti-fuite** — masquage des numéros, détection (texte + OCR), numéro
  **WhatsApp proxy monbail** pour absorber le canal de fuite plutôt que le combattre.
- **Plafonds légaux appliqués** — refus des annonces au-delà de 2 mois d'avance +
  2 mois de caution (loi n°2019-576).
- **Fonds de garantie monbail** — rend crédibles les promesses de remboursement ;
  subrogation contre le fraudeur grâce au KYC fort.
- **Recours internalisé** — arbitrage au barème, *blacklist*, dossier de preuve
  exportable, signalement aux opérateurs Mobile Money.

### Durcissement technique (M5)

- **Authentification** — argon2id, refresh tokens opaques hachés à rotation +
  détection de réutilisation, verrou anti-bruteforce par compte **et** par IP,
  session web en cookie `httpOnly` + `SameSite=Strict` + CSRF en double soumission.
- **Limitation de débit** — `@nestjs/throttler` sur Redis (cohérent multi-instance),
  strict sur `/auth/*` ; corps de requête borné, timeout, `helmet` + HSTS.
- **Étanchéité** — filtre d'exception global (aucune trace de pile ni de SQL en
  réponse, `requestId` de corrélation), Swagger coupé en production, garde-fou qui
  **refuse de démarrer** avec des secrets faibles ou de développement en prod.
- **Conteneurs** — processus non-root, `no-new-privileges`, `cap_drop: ALL`, web en
  `read_only`, bases liées à `127.0.0.1`.
- **Chaîne de contrôle** — `pnpm security` (audit des dépendances de production
  filtré, Semgrep, gitleaks) + CI GitHub (mêmes contrôles + Trivy sur les images).
  SonarQube CE en profil optionnel (`docker compose -f docker-compose.security.yml up`).

Modèle de menace, contrôles détaillés, **checklist de mise en production** et
procédure d'incident : [docs/SECURITE.md](docs/SECURITE.md).

## Modèle économique & anti-contournement

Le risque business majeur d'une marketplace de bail est la **désintermédiation** : les
parties se rencontrent via monbail puis concluent hors plateforme pour éviter la
commission — aggravé en Côte d'Ivoire par la culture cash et WhatsApp. Détail et
registre : [docs/ANALYSE-RISQUES.md](docs/ANALYSE-RISQUES.md) (§Partie B).

Réponse : **ne pas dépendre d'une commission unique à la mise en relation**, mais
empiler des sources de valeur dont la sortie de plateforme fait perdre le bénéfice :

- **Frais de déblocage contact/visite** faibles, payés tôt (ordre de grandeur du frais
  de démarcheur déjà pratiqué) — capte la valeur **avant** le point de fuite.
- **Commission de séquestre** prélevée à la source, jamais facturée après coup, et qui
  **conditionne la garantie de remboursement**.
- **Gestion locative** — encaissement du loyer mensuel, reversement automatique,
  quittances : produit d'ancrage récurrent.
- **Caution séquestrée** — lien maintenu jusqu'à la fin du bail.
- **monbail Score** — historique de fiabilité portable ; le contournement le détruit.
- **Abonnements** multi-biens / agences, **options** (mise en avant, GLI, paiement
  fractionné de l'avance), **incitations positives** (cashback si tout le parcours est
  fait dans l'app).
- **Détection comportementale du contournement** + sanctions graduées (perte de badge,
  déclassement, suspension, perte de la garantie).

## Souveraineté des données & IA

Dès le MVP, la base isole un schéma PostgreSQL **`analytics`** séparé, *append-only* et
**sans donnée personnelle** (identifiants hachés et salés), alimenté de façon
asynchrone. Il constitue le socle d'un futur moteur de prix dynamique, d'appariement
intelligent et d'anti-fraude prédictif — sans jamais exposer les données nominatives
au pipeline d'entraînement. Détail :
[docs/SOUVERAINETE-DONNEES.md](docs/SOUVERAINETE-DONNEES.md).

## Stack technique *(validée — jalon M0)*

| Couche | Choix | Justification courte |
|---|---|---|
| Backend | **NestJS** (Node.js / TypeScript) | WebSocket de première classe pour le chat + adapter Redis ; modules/DI/guards adaptés à une machine à états financière auditable ; langage unique avec le front. |
| Base de données | **PostgreSQL** + **Redis** | Relationnel pour comptes/annonces/transactions/baromètre ; Redis pour sessions chat, présence, cache, files BullMQ. |
| Web | **Next.js** (TypeScript) + Tailwind CSS | Responsive PC/smartphone, rendu serveur pour le référencement. |
| Mobile natif | **React Native (Expo)** | Partage TS + validation + client d'API avec le web via monorepo ; caméra in-app, push, biométrie, hors-ligne. |
| Monorepo | **pnpm workspaces + Turborepo** | `apps/` (api, web, mobile, admin) + `packages/` (domain, api-client, ui, config). |
| Stockage images | **S3-compatible** (MinIO en local) | Filigrane + compression multi-résolutions via worker. |
| Paiement | Interface `PrestatairePaiement` + **simulateur Mobile Money fonctionnel** | Connecteurs CinetPay / Bizao / opérateurs documentés et branchables sans toucher à la machine à états. |
| Conteneurisation | **Docker** multi-étapes + `docker-compose` | PostgreSQL, Redis, MinIO, API, Web ; healthchecks DB ; cible de déploiement **VPS unique**. |

## Installation & lancement local

### Tout-en-conteneurs (recommandé)

```bash
git clone <url>
cd monbail
cp .env.example .env         # les valeurs par défaut suffisent en local
docker compose up --build    # PostgreSQL, Redis, MinIO, API, Web
```

- Web : http://localhost:3000
- API : http://localhost:3001/api — doc Swagger : http://localhost:3001/api/docs
- Santé API : http://localhost:3001/api/health
- Console MinIO : http://localhost:9001

Les migrations Prisma sont appliquées automatiquement au démarrage du conteneur `api`.
Pour injecter les données de démonstration (comptes + annonces types) :

```bash
docker compose exec api pnpm db:seed
```

### Développement hors conteneur

Prérequis : Node ≥ 20, pnpm ≥ 9, une base PostgreSQL et un Redis accessibles.

```bash
pnpm install
pnpm --filter @monbail/domain build
docker compose up -d postgres redis minio   # ou vos propres services
cp .env.example .env                          # ajuster DATABASE_URL / REDIS_HOST
pnpm --filter @monbail/api db:migrate
pnpm --filter @monbail/api db:seed
pnpm dev                                       # api + web en watch (Turborepo)
```

### Comptes de démonstration (après `db:seed`)

| Rôle | Téléphone | Mot de passe | KYC |
|---|---|---|---|
| Admin | `+2250700000000` | `monbail123` | vérifié |
| Propriétaire | `+2250101010101` | `monbail123` | vérifié |
| Locataire | `+2250202020202` | `monbail123` | vérifié |

Un nouveau compte créé via `/inscription` démarre au statut KYC *non vérifié* : le
parcours `Mon compte › Vérifier mon identité` permet de le faire passer *en cours*,
puis l'admin le valide depuis `Administration › Vérifications KYC`.

### Parcours & routes livrés (M1 → M4)

| Domaine | API (`/api/…`) | Web |
|---|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `POST /auth/change-password`, `GET /auth/me`, `GET /auth/csrf` | `/inscription`, `/connexion`, `/compte/mot-de-passe` |
| Profil | `GET /users/me`, `PATCH /users/me`, `GET /users/:id` | `/compte`, `/compte/profil` |
| Uploads | `POST /uploads/sign` (URL signée MinIO, upload direct navigateur → stockage) | — |
| KYC | `GET /kyc/me`, `POST /kyc/submit`, `GET /kyc/pending` *(admin)*, `GET /kyc/:userId` *(admin)*, `POST /kyc/decisions` *(admin)* | `/compte/verification`, `/admin/kyc` |
| Agences | `POST /organisations/onboarding`, `GET /organisations/mine`, `GET /organisations/pending` *(admin)*, `POST /organisations/:id/decisions` *(admin)* | `/compte/agence`, `/admin/agences` |
| Annonces (bailleur) | `POST /listings`, `PATCH /listings/:id`, `POST /listings/:id/resoumettre`, `POST /listings/:id/retirer`, `GET /listings/mine`, `GET /listings/mine/:id` | `/compte/annonces`, `/compte/annonces/nouvelle`, `/compte/annonces/:id/modifier` |
| Annonces (public) | `GET /listings` (filtres `transactionType` / `categorie` / budget ± 10 % / `prixMin`-`prixMax`), `GET /listings/:id`, `POST /listings/:id/signalements` | `/annonces` (onglets location/vente), `/annonces/:id` |
| Modération | `GET /admin/listings/pending`, `GET /admin/listings/:id`, `POST /admin/listings/:id/moderation` | `/admin/annonces` |
| Assistant budget | `GET /recherche/assistant-budget` (exact + approchant ± 10 %), `GET /recherche/soutenabilite` (règle du tiers + colocation) | `/assistant-budget` |
| Baromètre | `GET /barometre` (synthèse commune + détail type, location/vente), `POST /barometre/recalculer` *(admin)* | `/barometre` |
| Recherches sauvegardées | `GET/POST/PATCH/DELETE /recherche/sauvegardees`, `GET /recherche/sauvegardees/:id/resultats`, `POST /recherche/alertes/executer` *(admin)* | `/compte/recherches`, `/compte/recherches/:id` |
| Notifications | `GET /notifications`, `POST /notifications/:id/lu`, `POST /notifications/tout-lu` | `/notifications` |

Sécurité : mots de passe **argon2id**, refresh tokens opaques stockés hachés (SHA-256 +
poivre) avec **rotation** et détection de réutilisation, IP/empreintes **pseudonymisées**
avant journalisation, pièces KYC **et photos d'annonces originales** servies uniquement
via URL signées à durée limitée (seule la version filigranée des photos est publique).
Depuis M5 : session web en cookie `httpOnly` + CSRF, limitation de débit Redis, verrou
anti-bruteforce, filtre d'exception étanche, conteneurs non-root. Voir
[docs/SECURITE.md](docs/SECURITE.md).

**Analyse de sécurité** : `pnpm security` enchaîne l'audit des dépendances de
production (filtré par `security/audit-allowlist.json`), gitleaks et Semgrep. La CI
GitHub (`.github/workflows/ci.yml`) rejoue ces contrôles et scanne les images avec
Trivy. Analyse de fond optionnelle : `docker compose -f docker-compose.security.yml up`
puis `sonar-scanner` (SonarQube CE, `http://localhost:9002`).

**Rattachement d'un bien** : au moins un identifiant (compteur CIE, compteur SODECI,
référence foncière) — sauf `zoneNonDesservie` pour les quartiers sans branchement
CIE/SODECI, où l'anti-doublon se fait par proximité GPS (60 m). Pour une **vente**, la
référence foncière est obligatoire. Plafonds loi n°2019-576 (avance et caution ≤ 2
mois) refusés à la publication **pour le bail d'habitation uniquement** — le bail
commercial (magasin, local, entrepôt) a des montants libres, seulement déclarés.

**Baromètre du marché** : à la publication d'une annonce, un `MarketSample` est
enregistré (loyer *ou* prix, ramené au m²). Un `@Cron` quotidien agrège ces points en
`BarometreAgregat` — médiane et moyenne par `(transaction, commune, catégorie, type)`
au-delà de `BAROMETER_MIN_SAMPLE` observations. `GET /barometre` sert la synthèse ;
l'agrégat se recalcule aussi à la volée s'il est vide.

**Assistant budget & alertes** : depuis un budget cible, l'API sépare les annonces
« dans le budget » (loyer ≤ cible) des « approchantes » (jusqu'à +10 %). Avec un
revenu mensuel, elle applique la règle du tiers et suggère la colocation si le
loyer médian de la zone dépasse le budget soutenable seul. Une recherche
sauvegardée avec alertes est balayée toutes les 5 min : toute nouvelle annonce
correspondante génère une notification in-app (une seule fois, via `SavedSearchHit`).

## Documentation

- [docs/CAHIER-DES-CHARGES.md](docs/CAHIER-DES-CHARGES.md) — logique métier, comptes,
  machines à états, fonctionnalités premium, architecture multiplateforme.
- [docs/ANALYSE-RISQUES.md](docs/ANALYSE-RISQUES.md) — registre exhaustif des failles
  terrain et business, avec contre-mesures traçables.
- [docs/RAPPORT.md](docs/RAPPORT.md) — journal daté des décisions et jalons.
- [CLAUDE.md](CLAUDE.md) — cadrage de la mission.

## Licence

Projet privé. Tous droits réservés.
