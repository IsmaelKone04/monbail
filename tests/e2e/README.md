# Tests end-to-end — monbail

Suite de tests de bout en bout, un fichier par jalon, exécutés en **boîte noire**
contre une stack `docker compose` réelle (API + PostgreSQL + Redis + MinIO). Ils
complètent les tests unitaires `vitest` (`pnpm test`) : ceux-ci vérifient les
fonctions pures et les services isolés, ceux-là vérifient les **parcours HTTP
complets**, les machines à états, les webhooks signés et la cohérence en base.

Historiquement ces scripts vivaient hors dépôt et étaient jetés après chaque
jalon ; ils sont désormais versionnés et rejoués en CI (correction **C7**).

## Prérequis

```bash
# à la racine du dépôt
docker compose up -d --build
pnpm --filter @monbail/api db:seed          # comptes + annonces de démonstration
```

La stack doit tourner en `NODE_ENV=development` avec `PAYMENT_PROVIDER=simulator`
et `SMS_PROVIDER=console` (valeurs par défaut de `.env.example`). Certains
scripts utilisent `docker compose exec -T postgres psql …` / `redis-cli` pour
préparer et nettoyer leurs données — ils doivent donc être lancés depuis la
racine du dépôt (le runner s'en charge).

## Lancer

```bash
tests/e2e/run.sh                        # toute la suite, dans l'ordre des jalons
tests/e2e/run.sh m6-sequestre m7-chat   # un sous-ensemble
bash tests/e2e/m11-services.sh          # un script isolé
```

Variables d'environnement (surcharge facultative) : `API`
(`http://localhost:3001/api`), `WS` (`http://localhost:3001`), `WEBHOOK_SECRET`
(`dev_payment_webhook_secret_16plus`).

Chaque script sort en code ≠ 0 si au moins une assertion échoue ; `run.sh`
agrège et sort en échec dès qu'une suite tombe.

## Contenu

| Script | Jalon | Couvre |
| --- | --- | --- |
| `m2.sh` | M2 | CRUD annonce, rattachement souple, modération, recherche budget ± 10 %, signalement |
| `m3.sh` | M3 | assistant budget, solvabilité, recherches sauvegardées + alertes, notifications |
| `m4a.sh` | M4 | marché location/vente, catégories, baromètre, `search_event` |
| `m5-security.sh` | M5 | limitation de débit, anti-bruteforce, en-têtes de durcissement, CSRF |
| `m6-sequestre.sh` | M6 | séquestre location : ouverture → financement → webhook signé → fonds → entrée → libération ; litige ; remboursement |
| `m7-chat.sh` | M7 | conversations REST, WebSocket `/chat`, masquage numéros/e-mails, signalement fraude |
| `m8-confiance.sh` | M8 | centre d'aide, tickets support, médiation, monbail Score, séparation des pouvoirs (C1) |
| `m9-monetisation.sh` | M9 | barème éditable, boosts d'annonce, pack vente sécurisée, reçus numérotés |
| `m10-prix-suggere.sh` | M10 | prix suggéré déterministe, affinage quartier / repli commune, écart figé |
| `m11-services.sh` | M11 | place de marché de services : estimation publique, dépôt, qualification admin, garde-fous, avis |
| `m13-mot-de-passe.sh` | M13 | réinitialisation de mot de passe : OTP SMS, anti-énumération, rotation des sessions |
| `m14-localisation.sh` | M14 | `POST /geo/resoudre` : coords d'un lien Maps, garde SSRF, refus audité |
| `m15-courte-duree.sh` | M15 | meublé courte durée : devis, anti-chevauchement, séquestre sans caution, libération +24 h, barème d'annulation |
| `m16-formulaire-annonce.sh` | M16 | `POST /listings` de bout en bout pour 5 archétypes de bien + `PATCH` courte durée |
| `m21-versements.sh` | M21–M22 | versements sortants : échec d'un virement → `ECHOUE` → régularisation admin ; bénéficiaire sans compte Mobile Money |

## Limites connues

- Les scripts sont en **bash + `curl` + `psql`**, pas en `vitest`. Une réécriture
  en `supertest` contre l'app Nest en process (sans Docker) rendrait la suite
  jouable partout et plus rapide — évolution souhaitable, pas bloquante.
- Pas encore de helper partagé : chaque script redéfinit `chk` / `has` / `j`.
  Extraction dans un `lib.sh` commun à faire.
- Le premier passage juste après `docker compose up --force-recreate` peut
  toucher une course au démarrage (login admin renvoyant un corps vide) —
  relancer.
