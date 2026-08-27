# monbail

**Plateforme immobilière de particulier à particulier pour la Côte d'Ivoire.**
monbail connecte directement bailleurs et locataires, sans intermédiaire abusif, en
sécurisant la transaction et en restituant la caution. Pensée **mobile-first** pour le
marché ivoirien (l'essentiel du trafic se fait sur smartphone, en Mobile Money).

> État d'avancement : **phase de cadrage métier**. Le code n'a pas encore été généré.
> La logique métier et l'architecture fonctionnelle sont en cours de validation —
> voir [docs/CAHIER-DES-CHARGES.md](docs/CAHIER-DES-CHARGES.md),
> [docs/ANALYSE-RISQUES.md](docs/ANALYSE-RISQUES.md) et [docs/RAPPORT.md](docs/RAPPORT.md).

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
- **Assistant budget intelligent** — correspondances exactes ou approchantes (± 10 %),
  loyer soutenable calculé à partir du revenu, suggestion de colocation.
- **Baromètre des loyers** — prix moyen au m² par commune et type de bien.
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

## Stack technique *(proposée — en attente de validation)*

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

> À venir — sera renseigné à l'issue du scaffolding initial (jalon M0). Objectif :

```bash
git clone <url>
cd monbail
cp .env.example .env      # renseigner les clés locales
docker compose up --build # PostgreSQL, Redis, MinIO, API, Web
```

## Documentation

- [docs/CAHIER-DES-CHARGES.md](docs/CAHIER-DES-CHARGES.md) — logique métier, comptes,
  machines à états, fonctionnalités premium, architecture multiplateforme.
- [docs/ANALYSE-RISQUES.md](docs/ANALYSE-RISQUES.md) — registre exhaustif des failles
  terrain et business, avec contre-mesures traçables.
- [docs/RAPPORT.md](docs/RAPPORT.md) — journal daté des décisions et jalons.
- [CLAUDE.md](CLAUDE.md) — cadrage de la mission.

## Licence

Projet privé. Tous droits réservés.
