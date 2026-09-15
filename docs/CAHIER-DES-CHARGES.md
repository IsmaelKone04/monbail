# monbail — Cahier des charges fonctionnel

> Plateforme immobilière de particulier à particulier pour la Côte d'Ivoire, pensée
> pour **éliminer les intermédiaires abusifs**, **sécuriser la transaction** et
> **restituer la caution**. Ce document décrit la logique métier à valider **avant**
> le développement technique. Il intègre les contre-mesures du
> [registre de risques](./ANALYSE-RISQUES.md) dans des sections dédiées.
>
> Version 0.1 — 2026-08-27 — _à valider par Ismaël._

---

## 1. Vision et positionnement

- **Problème** : à Abidjan, louer un logement expose à la fraude (faux bailleurs,
  double location, avance encaissée puis disparition), à des intermédiaires informels
  qui multiplient les frais, et à la quasi-impossibilité de récupérer sa caution en
  fin de bail. Les recours juridiques sont lents et peu utilisés.
- **Proposition de valeur** : monbail n'est pas un simple site d'annonces. C'est un
  **tiers de confiance** qui vérifie les biens et les personnes, **séquestre les
  fonds**, **conserve la caution**, **arbitre les litiges** et construit un
  **historique de fiabilité réutilisable** pour chaque utilisateur.
- **Ce que monbail ne vend pas** : la mise en relation (gratuite dans les groupes
  Facebook/WhatsApp). **Ce que monbail vend** : la sécurité de la transaction, la
  restitution de caution, le score de fiabilité et la gestion locative.
- **Marché initial** : Grand Abidjan (Cocody, Yopougon, Marcory, Koumassi, Treichville,
  Abobo, Adjamé, Port-Bouët, Plateau, Bingerville), logements résidentiels à louer.
  Extension ultérieure : Bouaké, San-Pédro, Yamoussoukro ; puis colocation, meublé
  courte durée, vente.

## 2. Acteurs et périmètre des comptes

monbail gère **trois types de comptes** plus l'administration interne. Une personne
physique peut cumuler les rôles **Locataire** et **Propriétaire** sur un même compte.
**Gestionnaire/Agence** est une entité juridique distincte avec un onboarding
entreprise.

### 2.1 Locataire

| Élément                  | Détail                                                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Inscription              | Téléphone (identifiant principal) + mot de passe ; e-mail optionnel. **Mot de passe oublié** : code OTP par SMS (défaut) ou lien par e-mail — jeton à usage unique, toutes les sessions déconnectées après réinitialisation (`docs/SECURITE.md` § 12).                                                          |
| KYC requis               | Pièce d'identité (CNI ou passeport) + selfie _liveness_ + n° Mobile Money **au même nom**. Obligatoire avant toute mise sous séquestre.                                                                                                    |
| Peut publier une annonce | Non.                                                                                                                                                                                                                                       |
| Fonctions                | Recherche + assistant budget, déblocage de contact, chat sécurisé, demande de visite, signature du bail électronique, paiement via séquestre, paiement du loyer mensuel, état des lieux, demande de restitution de caution, avis vérifiés. |
| Actif rattaché           | **monbail Score** (historique de bon payeur), badges « Locataire fiable ».                                                                                                                                                                 |
| Monétisation             | Frais de déblocage de contact/visite ; frais de service à la transaction ; produits financiers optionnels (paiement fractionné de l'avance, voir §9).                                                                                      |

### 2.2 Propriétaire (particulier)

| Élément               | Détail                                                                                                                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| KYC requis            | Identité + selfie _liveness_ + n° Mobile Money nominatif.                                                                                                                                                                                                          |
| Vérification par bien | Justificatif de propriété (titre foncier / ACD / lettre d'attribution / attestation) **au même nom que le compte** ; option visite terrain (badge renforcé).                                                                                                       |
| Peut publier          | Oui, uniquement des biens dont il est propriétaire.                                                                                                                                                                                                                |
| Quota                 | Plafond gratuit d'annonces actives (paramétrable, ex. 3) ; au-delà, passage à l'offre multi-biens (abonnement léger).                                                                                                                                              |
| Fonctions             | Publication et gestion des annonces, agenda de visites, chat, génération et signature de bail, réception des fonds via séquestre, gestion locative simple (quittances, relances), suivi de la caution séquestrée, arbitrage des litiges, options de mise en avant. |
| Actif rattaché        | Note bailleur, badge « Bailleur vérifié » / « Propriété vérifiée sur place ».                                                                                                                                                                                      |
| Monétisation          | Commission prélevée dans le séquestre ; abonnement multi-biens ; options (boost, photos pro, visite vérifiée) ; commission de gestion locative si activée.                                                                                                         |

### 2.3 Gestionnaire / Agence agréée

| Élément                 | Détail                                                                                                                                                                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Onboarding entreprise   | **RCCM**, **agrément du Ministère de la Construction, du Logement et de l'Urbanisme**, carte professionnelle du dirigeant, attestation de régularité fiscale, KYC du dirigeant. Vérification manuelle par l'admin monbail avant activation.                                                                                          |
| Vérification par mandat | Upload du **mandat de gestion** signé du propriétaire pour chaque bien géré.                                                                                                                                                                                                                                                         |
| Structure du compte     | Entité « agence » + sièges **agents** avec RBAC : un agent ne voit et ne gère que **ses** mandats.                                                                                                                                                                                                                                   |
| Peut publier            | Oui, biens sous mandat, en illimité (abonnement).                                                                                                                                                                                                                                                                                    |
| Fonctions               | Tout le périmètre Propriétaire + **tableau de bord portefeuille** (occupation, impayés, échéances), **encaissement centralisé et reversement groupé** par monbail (l'agent ne touche jamais les fonds), comptabilité par mandat et export, génération de baux en série, états des lieux numériques, gestion multi-agents, accès API. |
| Contrôles               | Audit périodique de l'agrément, _mystery shopping_, **taux de litige public par agence**, responsabilité contractuelle sur les actes de ses agents, caution professionnelle.                                                                                                                                                         |
| Monétisation            | Abonnement mensuel par palier (nombre de mandats / d'agents) + commission de transaction **réduite** + options.                                                                                                                                                                                                                      |

### 2.4 Administration monbail

Modération des annonces ; validation KYC et vérification de propriété ; pilotage du
**réseau d'agents vérificateurs** ; arbitrage des litiges au barème ; gestion du
**Fonds de garantie** ; back-office du baromètre des loyers ; gestion des _blacklists_
et des signalements ; tableau de bord anti-fraude (alertes de contournement, doublons,
comptes multiples).

## 3. Vérification d'identité et de propriété _(couvre FT-01→05, FT-13, FT-15, FB-08)_

### 3.1 KYC des personnes

1. Saisie identité + upload recto/verso de la pièce (caméra in-app).
2. **Selfie avec détection de vivacité** (_liveness_) comparé à la photo de la pièce.
3. **Preuve Mobile Money** : micro-transaction ou vérification du nom du titulaire du
   compte MM ; le nom doit concorder avec la pièce. Le compte MM étant nominatif chez
   l'opérateur, c'est un signal d'identité fort, souvent plus fiable qu'une CNI.
4. **Unicité** : empreinte de la pièce + numéro MM + e-mail + empreinte d'appareil →
   un rejet si l'un de ces éléments est déjà rattaché à un autre compte actif.
5. Statuts : `NON_VÉRIFIÉ` → `EN_COURS` → `VÉRIFIÉ` → `SUSPENDU`. Ré-vérification
   périodique (pièce périmée, changement de numéro).

### 3.2 Vérification de propriété (par bien)

Niveaux de confiance **gradués et affichés** sur l'annonce :

| Badge                          | Conditions                                                                                                                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Documents vérifiés`           | Justificatif de propriété cohérent + nom concordant avec le KYC du bailleur + contrôle documentaire.                                                                                                    |
| `Propriété vérifiée sur place` | En plus : visite d'un **agent monbail assermenté** — photo géotaguée du bien + du **compteur CIE/SODECI**, constat de détention des clés, reconnaissance par le voisinage (gardien / chef de quartier). |
| `Mandat agence vérifié`        | Mandat de gestion signé + agence agréée.                                                                                                                                                                |
| `Non vérifié`                  | Annonce visible mais dégradée dans le classement, séquestre indisponible, avertissement affiché.                                                                                                        |

### 3.3 Anti-doublon et anti-photos volées

- **pHash** (hachage perceptuel) sur toutes les images + _reverse image search_ au dépôt.
- Photos de vérification **prises via la caméra in-app uniquement** (horodatage,
  géotag) — pas d'import galerie pour la validation.
- **Filigrane** monbail + identifiant d'annonce sur chaque image publiée.
- Clé d'unicité d'un bien = **point GPS + numéro de compteur** ; blocage si collision.

### 3.4 Réseau d'agents vérificateurs _(anti-corruption, FT-15)_

Agents **salariés** (jamais payés à l'acte) ; **affectation aléatoire** et rotation
géographique ; géolocalisation et photos horodatées obligatoires ; **double contrôle
sur échantillon aléatoire** par un second agent ; séparation stricte entre l'agent qui
**vérifie** et l'admin qui **valide** ; _mystery checks_ ; notation des agents,
sanctions et journal d'audit.

## 4. Cycle de vie de l'annonce

`BROUILLON` → `EN_MODÉRATION` → `PUBLIÉE` → `RÉSERVÉE` (séquestre en cours) →
`LOUÉE` → (`LIBÉRÉE` en fin de bail) ; états transverses `SUSPENDUE`, `REJETÉE`,
`EN_LITIGE`.

- Passage à `PUBLIÉE` : modération (contenu, plafond légal d'avance/caution FT-09,
  cohérence prix vs baromètre FB-07, badge de vérification).
- Passage manuel à `LOUÉE` sans séquestre : demande de justificatif (bail/quittance) +
  relance du locataire supposé + marquage pour le tableau anti-contournement (FB-06).
- Une seule transaction de séquestre active par bien (FT-07).

## 5. Machine à états du séquestre _(couvre FT-06, FT-07, FT-09, FT-11, FB-10)_

```
INITIÉE
  └─(locataire dépose avance + caution via Mobile Money)→ PAIEMENT_EN_ATTENTE
        └─(confirmation opérateur + délai de settlement)→ FONDS_SÉCURISÉS   [bien: RÉSERVÉ]
              ├─(locataire confirme l'entrée dans les lieux + délai de rétractation écoulé)
              │        → AVANCE_LIBÉRÉE_AU_BAILLEUR   [caution: CONSERVÉE par monbail]  → BAIL_ACTIF
              ├─(bien non conforme / clés non remises / rétractation)
              │        → REMBOURSEMENT_LOCATAIRE → CLÔTURÉE
              └─(désaccord)→ LITIGE → (arbitrage monbail au barème)
                                 → LIBÉRATION partielle / REMBOURSEMENT partiel → CLÔTURÉE
```

Règles :

- **Commission et frais de service prélevés à la source** dans le séquestre, jamais
  facturés après coup (FB-10).
- Montant d'avance + caution **plafonné** : refus si > 2 mois + 2 mois (FT-09).
- Fonds considérés `FONDS_SÉCURISÉS` seulement après le _settlement_ opérateur, pour
  neutraliser les annulations Mobile Money (FT-11).
- **Idempotence** de toutes les opérations de paiement (FT-22) ; réconciliation
  quotidienne avec les relevés opérateur.
- Tous les changements d'état sont **journalisés** (acteur, horodatage, preuve) et
  exportables comme dossier de preuve (FT-20).
- **Intégration Mobile Money** : interface `PrestatairePaiement` avec un prestataire
  **simulé pleinement fonctionnel** pour le MVP (initiation, webhook de confirmation,
  polling de statut, remboursement) ; connecteurs CinetPay / Bizao / opérateurs
  documentés et branchables sans changer la machine à états.

## 6. Gestion de la caution _(couvre FT-08 — problème n°1 des locataires)_

- La caution est **conservée par monbail** pendant toute la durée du bail, **jamais
  versée au bailleur**.
- **État des lieux numérique contradictoire** à l'entrée : pièces photographiées,
  datées, géotaguées, validées par les deux parties dans l'app.
- À la sortie : nouvel état des lieux ; comparaison entrée/sortie.
- **Restitution automatique sous 72 h de la part non contestée.**
- Part contestée : arbitrage monbail selon un **barème de vétusté et de dégradations**
  publié ; décision motivée ; voie de recours interne.
- Le bailleur ne peut pas « inventer » de dégâts non documentés à l'entrée.

## 7. Chat sécurisé & anti-fuite _(couvre FT-16, FB-09)_

- Messagerie **interne temps réel** (WebSocket) ; **numéros personnels masqués** par
  défaut.
- **Déblocage progressif** : le chat s'ouvre après paiement du frais de mise en
  relation ; les coordonnées directes ne sont **jamais** échangées dans le produit.
- **Détection des tentatives de partage de contact** : numéros en clair ou en toutes
  lettres (« zéro-sept-… »), suites de chiffres, mots-clés (« whatsapp », « appelle »,
  « western union », « avance cash »), **OCR sur les images** envoyées → message
  masqué + avertissement + sanction graduée (FB-09).
- **Alerte anti-arnaque en temps réel** : encart d'avertissement dès qu'un montant ou
  un mot-clé sensible apparaît (« Ne payez jamais une avance hors monbail »).
- **Numéro WhatsApp proxy monbail** (API WhatsApp Business) pour les utilisateurs qui
  refusent le chat in-app : la conversation reste tracée, le séquestre préservé
  (FT-16). On absorbe le canal plutôt que de le combattre.

## 8. Modèle économique & anti-contournement _(couvre FB-01→FB-05, FB-10, FB-12)_

**Principe directeur** : ne jamais dépendre d'une commission unique à la mise en
relation, structurellement contournable. Empiler des sources de valeur dont la sortie
de plateforme fait perdre le bénéfice.

| Levier                                      | Description                                                                                                                           | Rôle anti-contournement                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Frais de déblocage contact/visite**       | Payé par le locataire, ordre de grandeur du frais de démarcheur déjà pratiqué (1 000–2 000 FCFA). Remboursable si bien indisponible.  | Capte de la valeur **avant** le point de fuite (FB-02).                              |
| **Frais de service + commission séquestre** | Prélevés à la source lors de la transaction sécurisée. Réduits pour les agences.                                                      | Non facturables après coup (FB-10) ; conditionnent la **garantie de remboursement**. |
| **Gestion locative**                        | Encaissement du loyer mensuel par Mobile Money, reversement auto, quittance, relances, historique. Commission sur le flux encaissé.   | Produit d'**ancrage récurrent** ; sortir = reprendre les relances à la main (FB-03). |
| **Caution séquestrée**                      | Conservée par monbail toute la durée du bail.                                                                                         | Lien maintenu jusqu'à la fin du bail (FB-03).                                        |
| **monbail Score**                           | Historique de fiabilité portable et réutilisable (locataire bon payeur, bailleur sérieux).                                            | Actif que le contournement détruit (FB-04).                                          |
| **Abonnements multi-biens / agences**       | Paliers selon volume.                                                                                                                 | Monétise les gros comptes sans dépendre de la transaction.                           |
| **Options**                                 | Mise en avant, boost, photos pro, visite vérifiée, GLI, paiement fractionné.                                                          | Revenus additionnels, valeur perçue.                                                 |
| **Incitations positives**                   | Réduction de commission / cashback si tout le parcours est fait dans l'app ; tombola mensuelle des transactions complètes ; fidélité. | Récompense le non-contournement (FB-07 registre).                                    |

**Garantie monbail** (argument de vente central) : tout paiement passé par le séquestre
est **remboursé intégralement** en cas d'arnaque avérée, sous délai affiché, via le
Fonds de garantie. Hors séquestre : **aucune protection** — rappelé à chaque étape du
chat et du parcours.

**Détection du contournement** (FB-06, tableau de bord admin) : conversation active
puis annonce brutalement `LOUÉE` sans séquestre ; ratio leads/transactions anormal ;
paires de comptes qui échangent puis deviennent inactives ; chute du volume de
transactions d'un bailleur à volume de vues constant. **Sanctions graduées** :
avertissement, perte de badge, déclassement, suspension, perte de la garantie.

## 9. Fonctionnalités premium différenciantes

| #   | Fonctionnalité                                        | Valeur                                                                                                                      | Comptes concernés               |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| P1  | **Séquestre + Garantie monbail**                      | Élimine l'arnaque à l'avance ; remboursement garanti.                                                                       | Tous                            |
| P2  | **Caution séquestrée + restitution arbitrée 72 h**    | Résout le problème n°1 des locataires ivoiriens.                                                                            | Locataire, Propriétaire, Agence |
| P3  | **monbail Score** (fiabilité portable)                | Le bon locataire loue plus vite ; le bon bailleur loue mieux.                                                               | Locataire, Propriétaire         |
| P4  | **Gestion locative automatisée**                      | Encaissement MM, reversement, quittances, relances, tableau de bord, export fiscal/comptable.                               | Propriétaire, Agence            |
| P5  | **Baromètre des loyers**                              | Prix moyen au m² par commune et type de bien ; anti-surfacturation (FT-10) ; alertes « bien dans ton budget ».              | Tous (public)                   |
| P6  | **État des lieux numérique** horodaté / géotagué      | Preuve contradictoire entrée/sortie, barème.                                                                                | Tous                            |
| P7  | **Bail électronique conforme loi n°2019-576**         | Signature électronique, archivage, opposabilité, plafonds respectés.                                                        | Tous                            |
| P8  | **Assistant budget intelligent**                      | À partir du revenu → loyer soutenable (règle du tiers), correspondances exactes ou ± 10 %, suggestion de colocation.        | Locataire                       |
| P9  | **Colocation matching**                               | Marché étudiant/jeunes actifs très large à Abidjan.                                                                         | Locataire                       |
| P10 | **Mode diaspora**                                     | Visite en visio par un agent monbail, séquestre en devise, double validation.                                               | Locataire (étranger)            |
| P11 | **Assurance loyers impayés (GLI)**                    | Produit financier optionnel pour le bailleur.                                                                               | Propriétaire, Agence            |
| P12 | **Paiement fractionné de l'avance**                   | monbail avance, le locataire rembourse — besoin très fort, forte marge.                                                     | Locataire                       |
| P13 | **Mode économie de données + notifications SMS/USSD** | Fonctionne en réseau dégradé et pendant le délestage (FT-22).                                                               | Tous                            |
| P14 | **Chat proxy WhatsApp**                               | Absorbe le canal de fuite n°1 (FT-16).                                                                                      | Tous                            |
| P15 | **Alerte anti-arnaque temps réel**                    | Éducation contextuelle dans le chat.                                                                                        | Tous                            |
| P16 | **Annuaire des quartiers**                            | Sécurité, transports (gbaka, woro-woro), écoles, marchés, coupures d'eau/électricité — data communautaire.                  | Tous                            |
| P17 | **Attestation de résidence monbail**                  | Générée pour les baux passés par la plateforme — utile pour les démarches administratives ; incitation à ne pas contourner. | Locataire                       |

## 10. Recherche & assistant budget

- Endpoint de recherche renvoyant `correspondancesExactes` (loyer dans le budget +
  filtres commune / type / nombre de pièces / meublé) et `correspondancesApprochantes`
  (budget **± 10 %**), triées par pertinence puis par niveau de vérification.
- Assistant budget : revenu déclaré → loyer soutenable (≈ 1/3 du revenu) → filtres
  pré-remplis → suggestion de colocation si le budget est insuffisant pour un logement
  entier dans la zone visée.
- Alertes : nouvelle annonce correspondant aux critères sauvegardés (push + SMS).

## 11. Baromètre des loyers

- Service statistique : **loyer moyen au m²** agrégé par **commune** (Cocody,
  Yopougon, Marcory, Koumassi, Treichville, Abobo, Adjamé, Port-Bouët, Plateau,
  Bingerville…) et par **type de bien** (studio, 2/3/4 pièces, villa basse, duplex).
- Chaque agrégat affiche le **nombre d'observations** et la **fenêtre temporelle** ;
  masqué si l'échantillon est trop faible.
- Sources : loyers des annonces publiées + loyers réellement encaissés en gestion
  locative (plus fiables).
- Usage anti-fraude : détection des annonces au prix anormal (FB-07), objectivation
  du prix pour la diaspora (FT-10).

## 12. Recours & arbitrage _(couvre FT-20, FT-03)_

- monbail **internalise le recours** : arbitrage au barème + Fonds de garantie +
  _blacklist_ + signalement aux opérateurs Mobile Money.
- **Signalement communautaire** d'une annonce (« ce bien est en litige », « photos
  volées ») → gel de l'annonce + instruction.
- Dossier de preuve exportable (KYC, journal du séquestre, chat, paiements, états des
  lieux) prêt pour un huissier ou un tribunal ; partenariats juridiques pour les gros
  litiges.
- Subrogation : monbail indemnise puis se retourne contre le fraudeur (possible grâce
  au KYC fort).

## 13. Accessibilité & résilience _(couvre FT-17→19, FT-21, FT-22)_

- UX ultra-simplifiée, gros boutons, parcours guidé, **onboarding audio/vocal** en
  français accessible, résumé du bail en langage clair.
- **Assistance humaine** : support WhatsApp officiel vérifié + kiosques monbail dans
  les grandes communes / marchés.
- **Mode économie de données** : images légères multi-résolutions, cache agressif,
  reprise de parcours interrompu.
- **Notifications critiques par SMS/USSD** (paiement reçu, visite confirmée, fonds
  libérés, caution restituée), indépendantes de la connexion data.
- Saisie de localisation par **carte + point GPS + repères** ; communes/quartiers
  normalisés.
- Paiement **100 % Mobile Money**, jamais de carte bancaire obligatoire.

## 14. Architecture multiplateforme

- **Backend unique** (API REST + WebSocket versionnée) = **seule source de vérité**.
  Aucune règle métier dans les clients.
- **Web** : Next.js responsive (PC + mobile web), rendu serveur pour le référencement
  (capter « location Cocody » sur Google).
- **Mobile natif** : **React Native (Expo)** — partage TypeScript, schémas de
  validation et client d'API avec le web via un **monorepo**. Justification : langage
  unique, réutilisation de la logique de domaine, push natif, caméra in-app (photos
  horodatées de vérification), biométrie, mode hors-ligne. Flutter écarté (langage
  distinct, aucun partage avec le front web).
- **Monorepo** (pnpm workspaces + Turborepo) :

  ```
  apps/
    api      — NestJS (REST + WebSocket)
    web      — Next.js (responsive PC/smartphone)
    mobile   — Expo / React Native (Android prioritaire, iOS)
    admin    — back-office (peut être une section protégée de web)
  packages/
    domain      — types, schémas zod, règles métier pures (partagé)
    api-client  — client d'API typé, généré depuis l'OpenAPI
    ui          — jetons de design partagés
    config      — ESLint / TS / tsconfig communs
  ```

- **Contrat d'API** : OpenAPI généré depuis NestJS → client typé consommé par `web`,
  `mobile` et d'éventuels partenaires.
- **Notifications** : FCM (Android, dominant en CI) + APNs + SMS + WhatsApp Business.
- **Données** : PostgreSQL (comptes, annonces, transactions, baromètre) + Redis
  (sessions chat, présence, cache, files BullMQ pour filigrane / notifications /
  délais d'escrow). Stockage images S3-compatible (MinIO en local).
- **Conteneurisation** : Dockerfiles multi-étapes par application, `docker-compose.yml`
  maître (PostgreSQL, Redis, MinIO, API, Web), healthchecks DB, `.env.example`
  complet ; `docker-compose.prod.yml` + reverse proxy pour un déploiement **VPS
  unique**.

> ⚠️ Cette structure **monorepo** remplace la structure `/backend` `/frontend`
> `/docker` du plan initial, du fait de l'ajout du client mobile natif. À valider.

## 15. Conformité

- **Loi n°2019-576 du 26 juin 2019** relative au bail à usage d'habitation : caution
  plafonnée à 2 mois, encadrement de l'avance, préavis, révision du loyer. La
  plateforme **applique ces plafonds** à la publication et dans le bail généré.
- Protection des données personnelles (**ARTCI**) : consentement, minimisation,
  conservation limitée des pièces KYC, droit d'accès et de suppression.
- Lutte anti-blanchiment sur les flux séquestre : seuils de vigilance, conservation
  des preuves d'identité, déclaration de soupçon si nécessaire.
- Statut des agents vérificateurs et des agences : respect de l'agrément du Ministère
  de la Construction.

## 16. Périmètre du catalogue

monbail couvre l'ensemble du marché immobilier ivoirien de particulier à particulier :

- **Location** : logements nus ou meublés (studios, appartements, 2/3/4/5+ pièces,
  villas, duplex, maisons), **cours communes**, et **locaux commerciaux** (magasins,
  locaux, entrepôts — bail commercial, montants d'avance/caution libres).
- **Vente** : logements et maisons **en tout genre** (jamais « meublés » — la
  transaction porte sur le bâti), **terrains / parcelles** (nus, agricoles), et
  locaux commerciaux. Une référence foncière (ACD, lettre d'attribution, titre
  foncier) est exigée à la publication.

**Hors périmètre du MVP** : location meublée courte durée ; extension hors Abidjan ;
application iOS (après Android) ; intégration réelle des API Mobile Money (simulateur
fonctionnel au MVP, connecteurs prêts) ; scoring crédit avancé pour le paiement
fractionné (règles simples au départ) ; séquestre spécifique à la vente (arrhes +
acte notarié — cadré au jalon M6). Voir aussi les § 19 et § 20.

## 17. Décisions validées (2026-08-27)

Ismaël a délégué les arbitrages et donné le feu vert au développement. Sont
**verrouillés** :

1. **Monorepo pnpm/Turborepo** (`apps/` + `packages/`) — remplace `/backend` `/frontend`
   `/docker`.
2. **Client mobile natif React Native (Expo)** au périmètre, livré après le socle web.
3. **Modèle économique anti-contournement** : frais de déblocage précoce + commission
   séquestre à la source + gestion locative récurrente + monbail Score portable.
4. **Caution systématiquement séquestrée par monbail** toute la durée du bail.
5. **Réseau d'agents vérificateurs salariés** (affectation aléatoire, double contrôle).
6. **Backend NestJS** + Prisma + PostgreSQL + Redis + BullMQ ; temps réel Socket.IO +
   adapter Redis ; stockage S3-compatible (MinIO local) ; paiement via interface
   `PrestatairePaiement` + simulateur Mobile Money fonctionnel ; déploiement VPS unique
   via `docker-compose`.
7. **MVP livré en tranches verticales** M0→M12 (voir § 20), un commit local par
   jalon ; P1–P8 + baromètre + chat dans le premier lot, P9–P17 en itérations
   suivantes.

## 18. Souveraineté des données & évolution IA _(note `question.txt`)_

Dès le MVP, la base isole deux espaces **physiquement séparés** (multiSchema Prisma) :

| Schéma      | Contenu                                | Données personnelles                   |
| ----------- | -------------------------------------- | -------------------------------------- |
| `public`    | Métier (comptes, annonces, séquestres) | Oui                                    |
| `analytics` | Data Lake append-only                  | **Non** — identifiants hachés et salés |

Le schéma `analytics` capte : recherches (`search_event`), cycle de vie des annonces
(`listing_lifecycle_event`), issues réelles de transactions au séquestre
(`transaction_outcome`), signaux de fraude corrélés (`fraud_signal`). Écriture
**asynchrone** (BullMQ), hors du chemin critique des requêtes.

Cible (hors périmètre MVP, dépend du volume) : moteur de prix dynamique, appariement
intelligent, anti-fraude prédictif ; puis valorisation B2B (banques/assurances) et
publique (urbanisme, lien avec le simulateur de trafic d'Abidjan). Le pipeline
d'entraînement ne lira **que** `analytics`. Détail complet :
[SOUVERAINETE-DONNEES.md](./SOUVERAINETE-DONNEES.md).

## 19. Évolutions futures (post-MVP)

Fonctionnalités volontairement repoussées après le socle. Elles seront priorisées
au fil des retours terrain et du volume de données collecté.

> **Lot de demandes du 2026-09-08** (note `question.txt`), séquencé A → C → B → D → E :
> **A** réinitialisation de mot de passe — **livré** (jalon `m13`, voir
> `docs/RAPPORT.md` et `docs/SECURITE.md` § 12) ;
> **C** saisie de localisation par carte interactive **ou** collage d'un lien Google
> Maps — **livré** (jalon `m14`, `POST /geo/resoudre`, carte Leaflet/OSM ; le couple
> longitude/latitude brut a disparu de la saisie, le stockage et l'anti-doublon GPS
> sont inchangés — voir `docs/RAPPORT.md` et `docs/SECURITE.md` § 13) ;
> **B** résidences meublées courte durée — loyer au jour (demi-journée / journée /
> séjour prolongé), règlement intérieur (animaux, tabac, mineurs…), heures d'entrée
> et de sortie, **pas de caution** (fonctionnement type hôtel) — **livré** (jalon
> `m15`, `TransactionType.COURTE_DUREE`, module `reservations` : calendrier de
> disponibilité, demande → acceptation hôte → séquestre dédié `ReservationEscrow`
> sans caution, libération à l'arrivée + 24 h, 3 politiques d'annulation au choix
> de l'hôte ; E2E `m15-courte-duree` — voir `docs/RAPPORT.md`) ;
> **D** formulaire de dépôt d'annonce **adaptatif** selon la nature du bien
> (meublé courte durée, location, vente, terrain…) — **livré** (jalon `m16`,
> assistant multi-étapes web piloté par `plandeSaisieAnnonce` du domaine ; la
> modification d'annonce édite désormais aussi les conditions courte durée ; E2E
> `m16-formulaire-annonce` couvre `POST /listings` de bout en bout — voir
> `docs/RAPPORT.md`) ;
> **E** refonte UI/UX transversale (voir point 3 ci-dessous).

1. **Entraînement des modèles IA** (§ 18) — moteur de prix dynamique, appariement
   intelligent, détection de fraude autonome. Démarre après 6 à 12 mois de volume
   dans le schéma `analytics` ; création du rôle PostgreSQL `analytics_reader` à ce
   moment-là.
2. **Location-vente / bail avec option d'achat** — **livré** (jalon `m24`) : 4ᵉ
   nature de transaction (`TransactionType.LOCATION_VENTE`), traitée comme un lot
   dédié — nouveau modèle d'annonce (prix d'achat convenu, part de chaque mensualité
   créditée, durée de l'option) et nouvelle machine à états de séquestre
   (`LocationVenteTransaction`), distincte de la location et de la vente. Entrée
   dans les lieux adossée à la location classique (avance + caution, plafonds loi
   n°2019-576) ; échéances mensuelles déclenchées manuellement par l'acheteur-locataire
   (pas de cron), chacune créditant une part disclosée vers le prix convenu ; sortie
   adossée à la vente (acte notarié constaté par un admin) si l'option est levée —
   sinon le crédit accumulé est acquis au bailleur (non remboursé), à l'expiration du
   délai ou en cas d'annulation. Dispute/`MediationService` généralisés (FK nullable
   multi-flux) pour donner une vraie médiation à ce nouveau flux sans dupliquer une
   4ᵉ fois le motif court-séjour. Web uniquement (dépôt d'annonce et séquestre) ; le
   mobile affiche la fiche correctement sans nouveau parcours de paiement. Voir
   `docs/RAPPORT.md` et E2E `m24-location-vente`.
3. **Amélioration continue de l'UI/UX** — refonte visuelle mobile-first approfondie,
   recherche cartographique, galeries riches, parcours de publication guidé pas à pas,
   accessibilité (contrastes, tailles de cible tactile), et itérations d'ergonomie
   sur la base de tests utilisateurs ivoiriens.
4. **Services additionnels payants à l'emménagement** (note `question.txt`,
   **jalon M11**) — **déménagement** (transport des biens vers le nouveau logement)
   et **ménage / préparation** du logement avant l'arrivée. Tarif variable selon la
   taille et le type de bien. À intégrer au parcours post-réservation et au séquestre
   (paiement du service via la plateforme, mise en relation avec des prestataires
   référencés). Démarrer par une simple capture d'intérêt à la réservation avant de
   construire la place de marché complète.

## 20. Feuille de route des jalons

Tranches verticales, **un commit local par jalon**, chaque jalon livre l'API **et**
les écrans web. M0–M4 sont livrés (voir `docs/RAPPORT.md`).

| Jalon  | Contenu                                                                                                                                                                                                                                                                                                      | État |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| M0     | Fondations : monorepo, schéma Prisma, infra Docker                                                                                                                                                                                                                                                           | ✅   |
| M1     | Authentification / KYC / RBAC / stockage objet                                                                                                                                                                                                                                                               | ✅   |
| M2     | Annonces : CRUD, rattachement, filigrane, modération                                                                                                                                                                                                                                                         | ✅   |
| M3     | Recherche / assistant budget / recherches sauvegardées / alertes                                                                                                                                                                                                                                             | ✅   |
| M4     | Marché élargi (location + vente, terrain, commerce) + baromètre                                                                                                                                                                                                                                              | ✅   |
| M5     | **Sécurité & durcissement** : rate limiting, verrouillage de compte, garde-fou secrets, filtre d'exception, cookies `httpOnly` + CSRF web, conteneurs non-root, CI de sécurité (Semgrep / `pnpm audit` / gitleaks / Trivy), primitives du flux d'argent (`WebhookVerifier`, idempotence), `docs/SECURITE.md` | ✅   |
| **M6** | **Séquestre + simulateur Mobile Money** : grand livre append-only en partie double, machine à états verrouillée (`SELECT … FOR UPDATE`), webhooks signés + déduplication, location **et** vente (flux distincts), arbitrage des litiges, `analytics.transaction_outcome`                                     | ✅   |
| **M7** | **Chat temps réel** : Socket.IO (namespace `/chat`) + adapter Redis multi-instances, auth WebSocket au handshake (JWT), une conversation par annonce, anti-fuite de coordonnées (numéros **et** e-mails masqués à l'écriture, corps original conservé), signalement anti-fraude + alerte admin, pièces jointes privées, écrans web `/compte/messages`                     | ✅   |
| **M8** | **Confiance & Support** : centre d'aide (Markdown), tickets de support (fil + notes internes + liens WhatsApp/tél.), médiation adossée au séquestre (`DisputeMessage`, litige `OUVERT→INSTRUCTION`), **monbail Score** déterministe (append-only, idempotent, badges), page transparence publique (agrégats arrondis), tableau de bord modération. Corrections C1 (admin ne transige plus — `NonAdminGuard`) et C2 (masquage anti-fuite leet / lettres parasites) | ✅   |
| **M9** | **Monétisation** : barème `PricingConfig` éditable admin + page tarifs publique ; **boosts d'annonce** (3 offres, paiement Mobile Money, remontée en recherche, expiration auto) ; **pack vente sécurisée** (vérif foncière + photos pro en workflow admin + mise en avant incluse) ; **reçus** numérotés HT/TVA/TTC (commission de séquestre, boost, pack), imprimables. Encaissements au grand livre (`PSP → COMMISSION_MONBAIL`). Publication + recherche gratuites ; jamais de péage de dépôt | ✅   |
| **M10** | **Prix suggéré** (baromètre v2, **déterministe, sans ML**) : `GET /barometre/prix-suggere` (rôles bailleur/gestion/admin) ; affinage au **quartier exact** quand l'échantillon suffit, sinon repli commune+type → commune+catégorie → commune ; médiane pondérée du prix/m² × surface, **arrondi commercial**, fourchette ± 15 %, positionnement du prix saisi ; panneau « prix du marché » au dépôt et à la modification d'annonce ; `Listing.prixSuggere` / `prixSuggereEcart` figés à la création (historisation pour le futur *Dynamic Pricing Engine*) | ✅   |
| **M11** | **Place de marché de services** (déménagement + ménage) — **étape 1 : capture d'intérêt**. Estimation **déterministe** (barème fixe : gabarit du logement × distance / options, arrondi à 5 000, ± 20 %) via `POST /services/estimation` (public) ; `POST /services/demandes` (usager non-admin) fige l'estimation et notifie l'équipe ; qualification / devis ferme / planification / prestataire par un admin ; avis usager (1–5) agrégé par prestataire ; **prestataires référencés** (annuaire public, pas d'auto-inscription) ; entrées `/services`, `/services/demande`, `/compte/services`, `/admin/services` + relance depuis le séquestre. **Aucun flux d'argent** (paiement plateforme + marketplace ouverte → phase 2) | ✅   |
| **M12** | **Application mobile** (`apps/mobile`, Expo SDK 54 / React Native 0.81 / expo-router 6) — cœur du parcours locataire / acheteur : recherche avec assistant budget, détail d'annonce → réserver (séquestre) / contacter le bailleur, suivi des séquestres (financer Mobile Money, confirmer l'entrée, litige), messagerie temps réel (WebSocket `/chat`), fil d'alertes, compte ; session par refresh token dans le trousseau chiffré (`expo-secure-store`) ; `@monbail/domain` partagé. Bundle Metro vérifié, `expo-doctor` 18/18. **+ audit global du projet** → constats C5–C8 dans `docs/CORRECTIONS-A-FAIRE.md` | ✅   |

Hors roadmap produit : entraînement des modèles IA (§ 18, dépend du volume de
données), produits B2B/B2G dérivés.
