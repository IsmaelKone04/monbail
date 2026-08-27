# Souveraineté des données & stratégie IA — monbail

> Ce document définit l'architecture de collecte et les règles de gouvernance qui
> transforment monbail, à terme, en plateforme de données prédictives (data-driven),
> **sans jamais compromettre la vie privée des utilisateurs ni la conformité**.
> Il est aligné sur la note de vision `question.txt` fournie par Ismaël.

## 1. Principe directeur

Deux espaces de données **physiquement séparés** dès le MVP, dans la même instance
PostgreSQL :

| Schéma        | Contenu                                                     | PII | Rétention |
| ------------- | ---------------------------------------------------------- | --- | --------- |
| `public`      | Comptes, annonces, messages, séquestres — données métier   | Oui | Durée de vie du compte + obligations légales |
| `analytics`   | Data Lake : événements agrégés, append-only                | Non | Illimitée (données non ré-identifiables) |

La séparation est implémentée via la fonctionnalité **multiSchema** de Prisma
(`apps/api/prisma/schema.prisma`) et garantie à la création du volume par
`docker/postgres/init.sql`.

## 2. Ce que le Data Lake collecte (schéma `analytics`)

Toutes les tables sont **append-only** (pas d'`UPDATE`, pas de `DELETE`), sans clé
étrangère vers `public.User`, et n'exposent que des identifiants **pseudonymisés par
hachage** (SHA-256 tronqué + sel rotatif quotidien pour les sessions).

| Table                     | Signal capté                                                                 | Usage IA cible |
| ------------------------- | --------------------------------------------------------------------------- | -------------- |
| `search_event`            | Commune, budget cible, critères, nombre de résultats, heure locale         | Demande réelle du marché, matchmaking |
| `listing_lifecycle_event` | Publication → vues → réservation → location ; loyer affiché ; jours d'expo  | Vacance locative, dynamic pricing |
| `transaction_outcome`     | Loyer demandé vs loyer réellement conclu au séquestre ; délai de conclusion | Vrai prix de marché après négociation |
| `fraud_signal`            | Hash IP / compte Mobile Money / device, motif, sévérité, confirmé ou non   | Anti-fraude prédictif |

### Règle de conformité (non négociable)

- **Aucune donnée personnelle** dans `analytics` : ni nom, ni numéro de téléphone en
  clair, ni photo, ni image de CNI, ni texte libre de message.
- Les numéros de téléphone, comptes Mobile Money et empreintes device n'entrent que
  **hachés et salés**, uniquement pour corréler des tentatives de fraude entre elles.
- Le pipeline d'entraînement IA lira **exclusivement** le schéma `analytics`. Un accès
  en lecture séparé (rôle PostgreSQL `analytics_reader`) sera créé au moment où
  l'entraînement démarrera, sans droit sur `public`.
- Chiffrement au repos : disque VPS chiffré (LUKS) ; sauvegardes chiffrées avant
  envoi hors site.

## 3. Alimentation du Data Lake

L'écriture dans `analytics` se fait de façon **asynchrone** (jobs BullMQ), jamais dans
le chemin critique d'une requête utilisateur — pour ne pas ralentir l'application sur
des connexions mobiles lentes ou en cas de délestage.

```
requête HTTP ──▶ traitement métier (public) ──▶ réponse à l'utilisateur
                        │
                        └──▶ file "analytics" (Redis) ──▶ worker ──▶ INSERT analytics.*
```

## 4. Applications IA (post-collecte, 6 à 12 mois de volume)

1. **Dynamic Pricing Engine** — suggestion pédagogique du loyer optimal au bailleur au
   dépôt de l'annonce, calée sur la réalité statistique de sa zone, pour minimiser la
   vacance. Entrée : `listing_lifecycle_event` + `transaction_outcome`.
2. **Smart Matchmaking** — recommandation personnalisée par similarité de comportement
   de navigation implicite. Entrée : `search_event` + `listing_lifecycle_event`.
3. **Autonomous Fraud Detection** — analyse sémantique des annonces et des flux de
   messagerie par un modèle de langue spécialisé, pour bloquer les arnaques
   sophistiquées avant validation humaine. Entrée : `fraud_signal` + corpus de
   messages signalés (anonymisé au moment de l'extraction).

## 5. Valorisation externe (nouveaux produits)

- **Proptech B2B / banques & assurances** : rapports de risque et baromètres
  financiers prédictifs pour l'évaluation des crédits immobiliers.
- **Gouvernement / urbanisme** : modélisation des flux de densification de la
  population — les prédictions d'emménagement alimentent le simulateur de trafic
  routier d'Abidjan.

Ces produits n'exploitent que des agrégats non ré-identifiables issus de `analytics`.

## 6. État actuel (MVP)

- [x] Schéma `analytics` séparé, créé au provisioning de la base.
- [x] 4 tables append-only définies dans le schéma Prisma.
- [ ] Workers d'alimentation asynchrone (jalon M3 pour `search_event`, M5 pour
      `transaction_outcome`, M2/M6 pour `fraud_signal`).
- [ ] Rôle PostgreSQL `analytics_reader` (créé au démarrage de l'entraînement, hors
      périmètre MVP).
- [ ] Modèles ML (hors périmètre MVP — dépend du volume de données).
