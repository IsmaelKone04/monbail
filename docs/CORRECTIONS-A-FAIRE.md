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
- **Statut** : à faire

**Contexte.** Le compte `ADMIN` peut ouvrir un séquestre de location, faire une
offre de vente et démarrer une conversation, alors qu'il est censé seulement
gérer la plateforme. Deux causes :

1. Les routes `/escrow`, `/sequestre-vente`, `/chat/conversations` n'imposent
   aucun rôle : tout compte authentifié y a accès.
2. `RolesGuard` **et** `KycVerifiedGuard` traitent `ADMIN` comme un passe-partout
   (`if (user.role === UserRole.ADMIN) return true;`), donc l'admin saute aussi
   la vérification KYC.

**Risque concret.** Un admin peut ouvrir un séquestre en tant que locataire,
déclencher un litige, puis s'auto-arbitrer via `POST /admin/escrow/arbitrer` et se
virer les fonds. Conflit d'intérêt direct avec ses fonctions de modération, de
validation KYC et d'arbitrage.

**Correctif envisagé.**

- Garde-fou `assertActeurNonAdmin(role)` dans `EscrowService.open`,
  `SaleEscrowService.open` et `ChatService.startConversation` →
  `ForbiddenException` : « Un compte administrateur ne peut pas effectuer de
  transaction sur la plateforme. »
- Étendre au rôle agence `GESTIONNAIRE` s'il ne doit pas non plus être partie
  côté locataire/acheteur (à trancher).
- Retirer le contournement `ADMIN` de `KycVerifiedGuard` pour ces routes (l'admin
  n'a pas de KYC de partie).
- Un admin qui veut aussi utiliser le marché se crée un compte séparé —
  comportement voulu, à documenter.
- Tests : E2E « l'admin ne peut ni réserver, ni acheter, ni contacter un
  bailleur » (403).

**Rattachement** : jalon M8 (Confiance & Support — séparation des pouvoirs).

---

## C2 — Contournement du masquage anti-fuite par mélange chiffres / lettres

- **Ajoutée le** : 2026-09-01
- **Gravité** : moyenne (anti-désintermédiation FT-16 / FB-09)
- **Statut** : à faire

**Contexte.** `analyserMessageChat` masque un numéro s'il compte **≥ 8 chiffres**
au total (après conversion des chiffres écrits en toutes lettres). Un utilisateur
peut le contourner en insérant des lettres parasites entre les chiffres, ou en
remplaçant des chiffres par des lettres ressemblantes :

- `05p4j55p23k1` (lettres parasites intercalées) ;
- `o7 o8 o9 1o 11` (leetspeak : `o`→0, `l`/`i`→1, `s`→5…) ;
- `zéro cinq . p . quatre` (mélange lettres/mots/ponctuation).

Le comptage brut échoue dès qu'assez de chiffres sont remplacés par des
sosies, et la regex `NUMERO_BRUT` ne matche pas les runs interrompus par des
lettres.

**Correctif envisagé** (dans `packages/domain/src/phone-redaction.ts`, avec tests).

1. **Normalisation leet contextuelle** : remplacer `o/O→0`, `l/I→1`, `s/S→5`,
   `b→8`, `g→9`… **uniquement** quand le caractère est adjacent à un chiffre
   (évite de massacrer le texte normal).
2. **Détection de token « quasi-numéro »** : pour chaque token séparé par des
   espaces, si `longueur ≤ 20`, `≥ 5 chiffres` et `≥ 1 lettre` sans former un mot
   du dictionnaire courant → masquer le token entier.
3. **Run élargi** : nouvelle regex tolérant des lettres isolées entre les
   chiffres (`(?:\d[\s.\-]?[a-z]?){8,}` borné, sans quantificateur imbriqué pour
   rester linéaire), appliquée après la normalisation leet.
4. Recalculer la gravité : un token quasi-numéro vaut au moins autant qu'une
   séquence numérique longue.
5. Cas de test : les trois exemples ci-dessus + faux positifs à ne pas déclencher
   (« RDV samedi à 15h30 au 8e étage », « lot B118 îlot 7 »).

**Rattachement** : correctif de sécurité, à traiter avant M12 (idéalement adossé
à M8).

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
