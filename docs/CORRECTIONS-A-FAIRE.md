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
- **Statut** : **corrigé** (jalon M8, commit `8b341a4`)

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
- **Statut** : **corrigé** (jalon M8, commit `8b341a4`)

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
- **Statut** : à faire

Le schéma Prisma définit `DepositState = DETENUE | RESTITUEE_LOCATAIRE |
VERSEE_PROPRIETAIRE | PARTAGEE | EN_LITIGE` ; `packages/domain/src/enums.ts`
définit `CONSERVEE | EN_RESTITUTION | RESTITUEE | RETENUE_PARTIELLE | EN_LITIGE`.
Aucun code ne consomme encore l'enum côté domaine, donc pas d'impact runtime,
mais à réconcilier avant d'implémenter la restitution de caution (probable M9/M10).

---

## C4 — Le seed n'était pas idempotent (FK séquestre)

- **Ajoutée le** : 2026-09-02
- **Gravité** : basse (dev uniquement)
- **Statut** : **atténué** (jalon M8, commit `8b341a4`)

`prisma/seed.ts` faisait `listing.deleteMany({ ownerId })` puis recréait, ce qui
échouait (`P2003`) dès qu'une annonce de démo portait un séquestre ou une
conversation créés via l'app en test. Atténué : le seed ne supprime plus que les
annonces sans transaction rattachée et saute la recréation si le compteur CIE
existe déjà. Une refonte complète en `upsert` reste souhaitable.

---

## Audit global de fin de parcours

- **Ajoutée le** : 2026-09-01
- **Quand** : à l'issue du jalon **M12**, avant livraison finale.
- **Statut** : planifié

Passe complète sur tout le projet :

- **Bugs** — parcours fonctionnels de bout en bout, cas limites, conditions de
  course, cohérence des machines à états.
- **Incohérences UI/UX** — libellés, tonalités de badges, états vides, messages
  d'erreur, responsive mobile, navigation, doublons de composants.
- **Incohérences code** — conventions de nommage, duplication, `TODO` oubliés,
  types `any`, imports morts, divergences schéma Prisma ↔ `@monbail/domain`,
  routes non testées.
- **Sécurité** — reprise de `docs/SECURITE.md` § checklist de mise en production.
- **Docs** — `README`, `RAPPORT`, `CAHIER-DES-CHARGES`, `SECURITE` à jour.

Chaque constat vient s'ajouter à ce fichier avec un identifiant `C…`.
