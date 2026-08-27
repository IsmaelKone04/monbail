# CLAUDE.md — monbail

Ce fichier guide toute session Claude Code qui démarre dans ce dossier. Le projet a
désormais un nom et une spécification : **monbail**, une plateforme immobilière
de particulier à particulier pour le marché ivoirien, pensée pour éliminer les
intermédiaires, prévenir la fraude, et tourner entièrement sous Docker.

---

## 1. Posture attendue

Agis comme un **ingénieur logiciel full-stack senior, spécialiste DevOps et chef de
projet IT**, chargé d'architecturer puis de construire le MVP. Concrètement :

- Avant de générer le moindre code, produis un **plan d'architecture technique et une
  décomposition du projet** (roadmap), et présente-les à Ismaël.
- Écris du code de **qualité production** : logique complète et fonctionnelle, sans
  placeholder ni commentaire du type `// à implémenter plus tard`.
- Documente au fil de l'eau, pas à la fin.
- Pour toute action irréversible ou visible par d'autres — création du dépôt GitHub,
  push — proposer et attendre confirmation. Le travail local (code, commits locaux,
  fichiers Docker) peut avancer sans validation intermédiaire dès lors que le plan
  initial a été approuvé.

## 2. Le projet

**monbail** connecte directement bailleurs et locataires en Côte d'Ivoire, sans
intermédiaire, avec pour priorités la lutte contre la fraude et un usage pensé
mobile-first (l'essentiel du trafic ivoirien se fait sur smartphone).

### Choix de stack — à trancher et justifier, pas à appliquer sans réflexion

- **Backend** : Node.js (TypeScript, NestJS ou Fastify) **ou** Python (FastAPI).
  Choisir celui des deux qui garantit la meilleure performance pour le chat en temps
  réel et la gestion sécurisée des flux financiers (Mobile Money) — et documenter le
  raisonnement dans le plan d'architecture avant de trancher.
- **Frontend** : Next.js (TypeScript) + Tailwind CSS, entièrement responsive et
  optimisé pour les navigateurs mobiles.
- **Base de données** : PostgreSQL (comptes, annonces, données relationnelles) +
  Redis (cache, sessions de chat en temps réel).
- **Conteneurisation** : Dockerfiles multi-étapes pour le frontend et le backend,
  orchestration via `docker-compose.yml`.

### Fonctionnalités cœur du MVP

- **Authentification utilisateurs et biens, prête pour le KYC.** Contrôle d'accès par
  rôle (Bailleur, Locataire, Admin). Champs pour le dépôt de la CNI et des justificatifs
  de propriété.
- **Anti-fraude et séquestre (escrow).** Machine à états pour la transaction :
  annonce → paiement en séquestre (Mobile Money, en placeholder d'intégration) →
  inspection/vérification → libération des fonds ou remboursement.
- **Algorithme de budget intelligent.** Endpoint de recherche/filtre qui renvoie les
  correspondances exactes, ou à défaut les annonces approchantes (± 10 % du budget du
  locataire).
- **Baromètre des loyers.** Service statistique suivant le prix moyen au mètre carré,
  agrégé par commune (Cocody, Yopougon, Marcory…) et par type de bien.
- **Chat sécurisé.** Messagerie interne en temps réel (WebSockets) qui garde les
  numéros de téléphone personnels privés.

## 3. Git et gestion de projet

- Après validation du plan d'architecture :
  1. `git init` — dépôt local propre.
  2. `.gitignore` bloquant `node_modules`, `.env`, les volumes Docker, les
     configurations d'IDE.
  3. Structure claire à deux dossiers (ou monorepo) : `/backend`, `/frontend`,
     `/docker`.
  4. Créer et se placer sur une branche de fonctionnalité dédiée :
     `feature/mvp-monbail`.
  5. Écrire les modules backend, les migrations/schémas de base de données, les vues
     frontend et les fichiers de configuration — code complet et fonctionnel, jamais
     de placeholder.
- **Dépôt GitHub privé**, sur le compte personnel d'Ismaël
  (`https://github.com/IsmaelKone04`) — jamais un compte professionnel. Avant le
  premier commit, vérifier `git config user.email` : il doit s'agir de
  `161956722+IsmaelKone04@users.noreply.github.com` (`user.name` : `Ismaël koné`). Si
  ce n'est pas déjà la configuration globale de la machine, le poser en local pour ce
  dépôt.
- **Créer le dépôt distant et y pousser la branche demande une confirmation
  explicite d'Ismaël** — donner les commandes exactes plutôt que les exécuter sans
  accord (`gh repo create ... --private`, ajout du remote, `git push -u origin
  feature/mvp-monbail`).
- **`README.md` complet et tenu à jour** : objectif du projet, public visé, stack,
  installation, lancement en local, état d'avancement. Le maintenir à jour à chaque
  changement structurant, pas seulement à la fin.

## 4. Docker et environnement

- `Dockerfile` multi-étapes, fonctionnel, pour `/backend` et pour `/frontend`.
- `docker-compose.yml` maître qui démarre : PostgreSQL, Redis, l'API backend, le
  frontend Next.js.
- **Healthchecks** sur la base de données, pour que le backend ne démarre qu'une fois
  la base prête.
- `.env.example` documentant toutes les clés locales et d'intégration externe
  (structures d'API Mobile Money type CinetPay/Bizao, AWS S3 pour les images
  filigranées…).

## 5. Rapport d'avancement

Tenir un fichier de suivi (`RAPPORT.md` ou `docs/RAPPORT.md`), **mis à jour à chaque
avancée notable** — nouvelle fonctionnalité livrée, jalon atteint, arbitrage
important, changement de direction (par exemple le choix final NestJS vs Fastify vs
FastAPI, et pourquoi). Chaque entrée date, dit ce qui a changé et pourquoi, sans
dupliquer ce que `git log` raconte déjà. C'est le document qu'Ismaël peut lire pour
savoir où en est le projet sans rouvrir le code.

## 6. Portfolio

Une fois le projet dans un état présentable (au minimum un MVP qui tourne via
`docker-compose up --build`), l'ajouter au portfolio personnel d'Ismaël, dans
`c:\Portfolio\frontend\src\data\mockData.js`. Avant de le faire :

- Lire `c:\Portfolio\CLAUDE.md` pour les conventions de ce dépôt.
- **Règle d'or, non négociable** : ne jamais inventer de contenu. La description, les
  technologies et l'impact affichés doivent correspondre exactement à ce que le
  projet fait réellement à ce moment-là — pas à ce qu'il est censé devenir. Si le
  paiement Mobile Money n'est encore qu'un placeholder, le dire.
- Proposer le changement à Ismaël (diff à l'appui) avant de committer sur le dépôt du
  portfolio.

## 7. Livrables attendus à l'issue du scaffolding initial

- Le layout exact du dépôt (arborescence `/backend`, `/frontend`, `/docker`).
- Les commandes pour lancer l'ensemble en local : `docker-compose up --build`.
- Les instructions pour qu'Ismaël ajoute lui-même l'origine GitHub privée et pousse
  cette branche en sécurité, une fois qu'il a validé le contenu.

## 8. Méthode de travail

- Commencer par énoncer la stack retenue, le raisonnement d'architecture pour le
  contexte ivoirien, et la feuille de route — avant de générer et organiser les
  fichiers du dépôt.
- Langue française pour la documentation et les échanges ; les identifiants de code
  (variables, routes, noms de tables) peuvent rester en anglais si c'est l'usage du
  framework choisi.
- Ne jamais pousser sur le dépôt distant sans demande explicite.
