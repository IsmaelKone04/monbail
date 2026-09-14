# Corrections à faire — monbail

Registre des corrections identifiées en cours de route (bugs, failles, incohérences
UI/UX ou code). Les **nouvelles fonctionnalités** vont dans `question.txt`, pas ici.

Chaque entrée : identifiant, date d'ajout, gravité, contexte, correctif envisagé,
statut. Statuts : `à faire`, `en cours`, `corrigé (commit …)`, `abandonné (raison)`.

Convention : on ne supprime pas une entrée corrigée, on la marque `corrigé` avec le
hash du commit — la liste sert aussi d'historique des décisions.

---

## C1 — L'administrateur peut effectuer des transactions sur la plateforme

- **Ajoutée le** : 2026-09-01
- **Gravité** : élevée (séparation des pouvoirs / intégrité des litiges)
- **Statut** : **corrigé** (jalon M8, commit `598762b`)

**Problème.** Le compte `ADMIN` pouvait ouvrir un séquestre, faire une offre de
vente et démarrer une conversation : les routes de transaction n'imposaient aucun
rôle, et `RolesGuard`/`KycVerifiedGuard` traitent `ADMIN` comme un passe-partout.
Risque : un admin ouvre un séquestre en tant que locataire, déclenche un litige,
puis s'auto-arbitre via `POST /admin/escrow/arbitrer` et se vire les fonds.

**Correctif appliqué.** `NonAdminGuard` (`common/guards/non-admin.guard.ts`) sur
`POST /escrow`, `POST /escrow/financer`, `POST /sequestre-vente`,
`POST /sequestre-vente/arrhes`, `POST /chat/conversations`,
`POST /chat/conversations/:id/messages` → **403 pour un compte `ADMIN`**. Un admin
qui veut aussi utiliser le marché se crée un compte usager distinct. E2E M8 :
« l'admin ne peut ni réserver, ni contacter un bailleur » (403).

**Reste ouvert** : faut-il aussi bloquer le rôle agence `GESTIONNAIRE` côté
locataire/acheteur ? (à trancher, non bloquant).

---

## C2 — Contournement du masquage anti-fuite par mélange chiffres / lettres

- **Ajoutée le** : 2026-09-01
- **Gravité** : moyenne (anti-désintermédiation FT-16 / FB-09)
- **Statut** : **corrigé** (jalon M8, commit `598762b`)

**Problème.** `analyserMessageChat` ne masquait un numéro que s'il comptait ≥ 8
chiffres consécutifs (séparateurs de ponctuation tolérés). Contournable en
insérant des lettres parasites (`05p4j55p`) ou en remplaçant des chiffres par des
sosies (`o7 o8 o9 1o 11`).

**Correctif appliqué** (`packages/domain/src/phone-redaction.ts`, + 4 tests) :

1. `normaliserLeet` — substitue `o→0`, `l/I→1`, `s→5`, `b→8`, `g/q→9`, `z→2`
   **uniquement** quand la lettre touche un chiffre.
2. `masquerTokensObfusques` — masque un token (≤ 24 car.) si : ≥ 8 chiffres ;
   **ou** ≥ 5 chiffres avec une lettre isolée coincée entre deux chiffres
   (signature d'un numéro camouflé, pas d'une référence foncière qui a des blocs
   de lettres) ; **ou** après leet ≥ 8 chiffres. Un suffixe d'unité pur
   (`150000f`, `500m2`) est exclu.
3. `NUMERO_INTERROMPU` — regex tolérant une lettre entre chaque chiffre
   (`(?:\d[\s.-]?[a-zà-ÿ]?[\s.-]?){8,}`), linéaire.
4. Raison `NUMERO_OBFUSQUE` + gravité `+1` (contournement délibéré = signal fort).

Faux positifs vérifiés non déclenchés : `150000f`, `rdv 15h30 au 8e étage`,
référence foncière `TF12345COCODYRIV4`.

**Reste** : le cas `07-ab-08-cd-09` (deux lettres consécutives entre chiffres) est
accepté comme angle mort — diminishing returns.

---

## C3 — `DepositState` divergent entre Prisma et `@monbail/domain`

- **Ajoutée le** : 2026-09-02
- **Gravité** : basse (le modèle `Deposit` n'est pas encore câblé)
- **Statut** : **corrigé** (commit `dc2e94c`)

Le schéma Prisma définissait `DepositState = DETENUE | RESTITUEE_LOCATAIRE |
VERSEE_PROPRIETAIRE | PARTAGEE | EN_LITIGE` ; `packages/domain/src/enums.ts`
définissait `CONSERVEE | EN_RESTITUTION | RESTITUEE | RETENUE_PARTIELLE |
EN_LITIGE`. Aucun code ne consommait l'enum côté domaine (aucun impact runtime).

**Correctif appliqué.** L'enum domaine adopte les valeurs Prisma (plus
descriptives, parallèles au vocabulaire d'arbitrage `LIBERER_BAILLEUR` /
`REMBOURSER_LOCATAIRE` / `PARTAGE`). Ajout de `DEPOSIT_STATE_LABEL` dans
`packages/domain/src/labels.ts` et d'un commentaire de traçabilité côté schéma
Prisma. Pas de migration (colonne `Deposit.state` encore inutilisée, valeur par
défaut `DETENUE` inchangée).

---

## C4 — Le seed n'était pas idempotent (FK séquestre)

- **Ajoutée le** : 2026-09-02
- **Gravité** : basse (dev uniquement)
- **Statut** : **atténué** (jalon M8, commit `598762b`)

`prisma/seed.ts` faisait `listing.deleteMany({ ownerId })` puis recréait, ce qui
échouait (`P2003`) dès qu'une annonce de démo portait un séquestre ou une
conversation créés via l'app en test. Atténué : le seed ne supprime plus que les
annonces sans transaction rattachée et saute la recréation si le compteur CIE
existe déjà. Une refonte complète en `upsert` reste souhaitable.

---

## Audit global de fin de parcours

- **Ajoutée le** : 2026-09-01
- **Quand** : à l'issue du jalon **M12**, avant livraison finale.
- **Statut** : **réalisé** (jalon M12, 2026-09-07)

Passe effectuée sur tout le projet. Résultats :

- **Bugs / machines à états** — aucun défaut bloquant relevé. Les transitions
  séquestre (location + vente) restent verrouillées par `SELECT … FOR UPDATE` ;
  les montants sont recalculés serveur (tolérance 0). Les gardes de séparation
  des pouvoirs (`NonAdminGuard`, correction C1) couvrent bien séquestre, vente,
  chat **et** les routes M9/M11 ajoutées ensuite.
- **Code** — pas de `TODO`/`FIXME`/placeholder oublié dans `src/` (les seuls
  « placeholder » sont la détection de secrets faibles). Aucun `: any`,
  `as any`, `@ts-ignore` ni `@ts-nocheck`. `eslint-disable` limité à des cas
  justifiés (`<img>` Next, regex volontairement non linéaires du masquage
  anti-fuite). `pnpm -r typecheck` / `lint` / `test` au vert (domaine + api +
  web + mobile). Divergences d'enums Prisma ↔ `@monbail/domain` : **seule C3
  subsiste** (voir ci-dessus).
- **UI/UX** — libellés et tonalités de badges cohérents entre écrans ; états
  vides et messages d'erreur présents partout. **Constat C5** ci-dessous
  (`<img>` non optimisé).
- **Sécurité** — checklist `docs/SECURITE.md` inchangée ; M11 puis M12
  n'ajoutent pas de surface financière. Nouvel avis `image-size` (chaîne
  d'outils Expo, build-time) traité dans `security/audit-allowlist.json`.
- **Docs** — `README`, `RAPPORT`, `CAHIER-DES-CHARGES`, `SECURITE` mis à jour
  pour M12.

Constats ouverts par l'audit : **C5, C6, C7, C8** ci-dessous. C3 reste à traiter.

---

## C5 — Le web sert des `<img>` bruts au lieu de `next/image`

- **Ajoutée le** : 2026-09-07 (audit M12)
- **Gravité** : basse-moyenne (perf / coût data sur mobile ivoirien)
- **Statut** : **corrigé** (commit `b2c35bb` puis jalon C5)

`apps/web/src/components/listing-card.tsx`, `app/annonces/[id]/page.tsx` et
`app/admin/annonces/page.tsx` utilisaient `<img>` (3 occurrences). Aucune
dimension explicite (décalage de mise en page), pas de `decoding="async"`, pas
d'indice de priorité.

**Correctif appliqué (2026-09-07).** Les trois passent à `next/image`. Un
**loader maison** (`apps/web/src/lib/image-loader.ts`, câblé dans
`next.config.mjs`) renvoie l'URL du stockage telle quelle : on ne passe pas par
l'optimiseur `/_next/image` (qui, en conteneur, ne sait pas joindre l'hôte
public MinIO/S3 — l'URL rendue est publique, le serveur Next est isolé).
Bénéfice immédiat : dimensions explicites (zéro CLS), `loading="lazy"` par
défaut, `decoding="async"`, `priority` sur la photo principale du détail.

**Complément — redimensionnement réel (jalon C5, 2026-09-14).** Le worker de
filigrane (`listings/photo/image.util.ts`) produit désormais **trois variantes**
par photo — `thumb` (~480 px), `medium` (~900 px), `full` (~1600 px, largeurs
réglables via `LISTING_PHOTO_{THUMB,MEDIUM}_WIDTH`) — chacune filigranée et
encodée WebP séparément, stockées sous des clés prévisibles
(`<photoId>-thumb.webp` etc., `StorageService.watermarkKey`). Migration
`20260914090000_c5_photo_variantes` (`ListingPhoto.thumbnailKey`/`mediumKey`).
**Aucun changement de contrat API** : `photoUrl`/`photos[].url` continuent de
pointer vers la variante `full`, comme avant ; c'est `image-loader.ts` qui,
recevant la largeur demandée par `next/image` pour son `srcset`, réécrit le
suffixe vers `thumb`/`medium` quand c'est plus petit. Une carte de recherche
(320 px) télécharge ainsi ~14 Ko au lieu de l'image pleine largeur (~45 Ko) —
sensible sur les forfaits data ivoiriens. Clé historique sans suffixe (photos
traitées avant ce jalon) : le loader la sert telle quelle, sans casser.

---

## C6 — Libellés FR et `notificationTexte` dupliqués web ↔ mobile

- **Ajoutée le** : 2026-09-07 (audit M12)
- **Gravité** : basse (maintenabilité)
- **Statut** : **corrigé** (commit `dc2e94c`)

`apps/web/src/lib/labels.ts` et `apps/mobile/src/lib/labels.ts` redéfinissaient
les mêmes cartes (`ESCROW_STATE_LABEL`, `SERVICE_*_LABEL`, …) et surtout la
fonction `notificationTexte`. Web redéfinissait même des maps déjà exportées par
le domaine (`BOOST_OFFER_LABEL`, `RECEIPT_TYPE_LABEL`, `SERVICE_*`).

**Correctif appliqué.** Tout ce qui est **pur** vit désormais dans
`packages/domain/src/labels.ts` (déjà « source unique de vocabulaire ») :
~25 maps `Record<Enum, string>` (exhaustivité vérifiée au build), les formateurs
`formatXOF` / `formatDate` / `formatChatTime` / `montantAnnonce`, et
`notificationTexte`. `apps/web/src/lib/labels.ts` et
`apps/mobile/src/lib/labels.ts` ne font plus que **ré-exporter** (avec leurs noms
historiques) et définir les **tonalités de badges** (`*_TONE`), qui restent une
décision de charte propre à chaque client. Aucun des ~45 fichiers web
consommateurs n'a eu besoin d'être touché.

---

## C7 — Pas de suite end-to-end versionnée

- **Ajoutée le** : 2026-09-07 (audit M12)
- **Gravité** : moyenne (non-régression non reproductible)
- **Statut** : **corrigé** (commit `e45b463` puis jalon M22)

Chaque jalon avait été validé par un script E2E `curl`/`docker compose` (M2 →
M11), mais ces scripts vivaient hors dépôt et étaient jetés à la fin du jalon.
La CI ne lançait que `pnpm test` (unitaire) + audit + SAST + build d'images.

**Correctif appliqué.** Les 10 scripts sont récupérés et versionnés dans
`tests/e2e/` (un par jalon), avec un runner `tests/e2e/run.sh` (ré-ensemence la
base entre chaque script pour éviter la contamination des agrégats), un
`tests/e2e/README.md`, et un **job CI `e2e`** qui monte `docker compose`, attend
la santé de l'API, ensemence et lance la suite.

**Complément M22 (2026-09-10).** `m2`, `m3`, `m4a` réalignés sur le schéma
d'annonce courant (`transactionType` ajouté aux charges utiles, comptes du seed
et agrégats du baromètre remis à jour ; `m4a` n'avait besoin d'aucune retouche).
Les trois repassent dans le run par défaut de `tests/e2e/run.sh` — plus de liste
`STALE`. Toute la suite (14 scripts) est verte contre `docker compose`.

**Reste (non bloquant)** :

- Réécriture en `vitest` + `supertest` contre l'app Nest en process (sans
  Docker) : rendrait la suite jouable partout et plus rapide. Souhaitable, non
  bloquant.
- Extraction des helpers `chk` / `has` / `j` dans un `lib.sh` commun.

---

## C8 — `@types/react` et `typescript` figés hors des attentes d'Expo SDK 54

- **Ajoutée le** : 2026-09-07 (audit M12)
- **Gravité** : basse
- **Statut** : accepté temporairement (revoir à la prochaine montée de version)

L'ajout d'`apps/mobile` a fait cohabiter deux `@types/react` (web `19.2.x`,
Expo `~19.1.10`). Résolu par un `pnpm.overrides` forçant `@types/react@19.2.18`
et `@types/react-dom@19.2.5` pour tout le workspace ; `typescript` reste à
`5.6.3` (Expo attend `~5.9.2`). `apps/mobile/package.json` porte un
`expo.install.exclude` pour ces trois paquets afin qu'`expo install --check` ne
les signale plus. `expo-doctor` : 18/18. `tsc` mobile : vert.

**À faire** : lors de la prochaine montée de version (Expo SDK ou TypeScript du
monorepo), réaligner les trois versions et retirer l'`exclude` si possible.
