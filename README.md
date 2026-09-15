# monbail

**Plateforme immobilière de particulier à particulier pour la Côte d'Ivoire.**
monbail connecte directement bailleurs et locataires, sans intermédiaire abusif, en
sécurisant la transaction et en restituant la caution. Pensée **mobile-first** pour le
marché ivoirien (l'essentiel du trafic se fait sur smartphone, en Mobile Money).

> État d'avancement : **construction M0 → M12 livrée**, puis **lot produit A → E**
> (voir `docs/RAPPORT.md` pour le détail daté). L'**application mobile** (`apps/mobile`,
> Expo SDK 54 / React Native 0.81 / expo-router 6) couvre le cœur du
> parcours locataire / acheteur : **recherche avec assistant budget**, détail
> d'annonce → **réserver** (séquestre) / **contacter le bailleur**, **suivi des
> séquestres** (financer Mobile Money, confirmer l'entrée, ouvrir un litige),
> **messagerie temps réel** (WebSocket `/chat`), **fil d'alertes**, **compte**.
> Session par refresh token dans le trousseau chiffré de l'OS (`expo-secure-store`) ;
> `@monbail/domain` (enums, schémas Zod, barèmes) partagé avec l'API et le web.
> Les parcours lourds (dépôt KYC, création d'annonce, reçus, services) restent sur
> le web, vers lequel l'app renvoie. Bundle Metro vérifié, `expo-doctor` 18/18.
> Lancer : `pnpm --filter @monbail/mobile start`. Voir
> [apps/mobile/README.md](apps/mobile/README.md).
> **Lot produit A → E** (post-M12) : réinitialisation de mot de passe (A) ;
> localisation carte / lien Google Maps (C) ; meublé courte durée — loyer au jour,
> sans caution (B) ; formulaire de dépôt adaptatif (D) ; **refonte UI/UX
> transversale « Silent Luxury »** (E) — jetons monochromes, micro-bordures,
> glassmorphism, transitions liquides, appliquée à **toutes les pages web**
> (M17–M19) **et à l'application mobile** (M20 : police Inter, barre d'onglets
> translucide `expo-blur`, cartes arrondies, transitions natives). Détail daté
> dans [docs/RAPPORT.md](docs/RAPPORT.md).
> M12 clôt aussi le parcours par un **audit global** → constats C5–C8 dans
> [docs/CORRECTIONS-A-FAIRE.md](docs/CORRECTIONS-A-FAIRE.md).
> **Post-M12 — paiement Mobile Money réel** : adaptateur **CinetPay**
> (`PAYMENT_PROVIDER=cinetpay`) pour les encaissements Orange / MTN / Moov / Wave.
> `initiate` renvoie une **URL de page de paiement hébergée** (redirection du
> web / du mobile) ; le webhook `x-token` est vérifié **puis** le statut est
> confirmé via `/v2/payment/check`. Le simulateur reste le défaut hors
> production. **Post-M20 — versements sortants CinetPay (M21)** : l'API *Transfer*
> est branchée (`CinetPayTransferClient` + balayage `CinetPayTransferSweepService`,
> statut faisant foi via `/v1/transfer/check/money`). Libérations et
> remboursements partent réellement en Mobile Money ; un virement en échec est
> gelé et régularisable depuis *Administration › Séquestres › Versements*.
> [docs/SECURITE.md](docs/SECURITE.md) § 7.6. **M22 — durcissement** : un
> versement dont le bénéficiaire n'a pas de compte Mobile Money est lui aussi
> créé (en échec, motif explicite) et rejoint la file de régularisation — plus
> aucun virement dû n'est invisible ; suite E2E `tests/e2e/` complète (14
> scripts) remise au vert. **C5 — photos** : le worker de filigrane produit
> trois variantes par photo (thumb/medium/full) que `image-loader.ts` choisit
> selon la largeur demandée par `next/image`, sans changer l'API ; les 8
> annonces de démo du seed ont maintenant une vraie photo (pipeline réel,
> licences CC créditées dans `apps/api/prisma/seed-photos/CREDITS.md`).
> **C8 — dérive de versions mobile** : `typescript` et `@types/react`/`-dom`
> alignés sur ce qu'attend Expo SDK 54 (`typescript ^5.9.2` partout,
> `@types/react` unifié à `19.3.0` — l'unification reste nécessaire à cause
> des peer deps `"*"` de Radix UI, voir `docs/CORRECTIONS-A-FAIRE.md`).
> Dernier constat de l'audit M12 refermé.
> **M23 — vidéo de visite** : chaque annonce accepte déjà 3 à 12 photos
> (inchangé depuis M2) et peut désormais joindre **une vidéo de visite
> facultative**, filigranée sur toute sa durée par un pipeline ffmpeg dédié
> (même motif anti-vol que les photos, ré-encodage H.264/AAC, vignette
> filigranée) — dépôt sur le web, lecture sur le web **et** l'app mobile
> (`expo-video`). [docs/SECURITE.md](docs/SECURITE.md) § Stockage.
> **M24 — location-vente (bail avec option d'achat)** : 4ᵉ nature de
> transaction, séquestre dédié (`LocationVenteTransaction`) distinct des
> trois autres. Loyer, avance et caution comme un bail classique (mêmes
> plafonds loi n°2019-576) ; une part disclosée de chaque mensualité est
> créditée vers un prix d'achat convenu — détenue en séquestre, acquise au
> bailleur si l'option n'est pas levée à temps. Option levée → acte notarié
> constaté par un admin, solde réglé chez le notaire comme pour une vente
> classique. Échéancier **manuel** (pas de prélèvement automatique en V1) ;
> médiation généralisée à ce nouveau flux. Web uniquement (dépôt d'annonce et
> séquestre) ; l'app mobile affiche la fiche sans nouveau parcours de
> paiement. [docs/SECURITE.md](docs/SECURITE.md) § 15.
> Rappel M11 — place de marché de services (étape 1 : capture d'intérêt).
> Déménagement + ménage auprès de **prestataires référencés** ; estimation
> **100 % déterministe** (`POST /services/estimation`, public) ; `POST
> /services/demandes` fige l'estimation, l'équipe qualifie / devise / planifie ;
> avis usager (1–5) agrégé par prestataire. **Aucun flux d'argent**. Écrans
> `/services`, `/services/demande`, `/compte/services`, `/admin/services`. Flag
> `SERVICE_MARKETPLACE_ENABLED`.
> Rappel M10 — prix suggéré (baromètre v2) : au dépôt d'une annonce, un **loyer /
> prix conseillé déterministe** (sans IA) — médiane pondérée du prix au m² observé
> (**quartier exact** si l'échantillon suffit, sinon commune + type de bien) × la
> surface, arrondie ; fourchette ± 15 %, positionnement en direct du prix saisi ;
> indicatif, **jamais bloquant** ; `GET /barometre/prix-suggere`. Écart figé sur
> l'annonce (`prixSuggere`, `prixSuggereEcart`).
> Rappel M9 : **jalon monétisation**. **Publier une annonce et
> chercher restent gratuits** ; monbail se rémunère sur le séquestre (commission
> désormais **visible** sur `/tarifs`) et sur des **options facultatives** : **boosts
> d'annonce** (3 offres, paiement Mobile Money, remontée en tête de recherche +
> badge « ★ En avant », expiration automatique) et **pack vente sécurisée**
> (vérification du titre foncier + photos pro en workflow admin + mise en avant
> incluse). **Reçus** numérotés (`REC-2026-00001`), HT / TVA / TTC, imprimables,
> émis pour chaque commission de séquestre, boost et pack. Barème `PricingConfig`
> **éditable par un admin sans redéploiement**. Encaissements tracés au grand livre
> (`PSP → COMMISSION_MONBAIL`). `NonAdminGuard` étendu aux achats. Détail :
> [docs/SECURITE.md](docs/SECURITE.md) § 10.
> Rappel M8 : centre d'aide, tickets de support, médiation des litiges, **monbail
> Score** déterministe, page transparence, tableau de bord modération, séparation
> des pouvoirs ([docs/SECURITE.md](docs/SECURITE.md) § 9).
> Rappel M7 : messagerie temps réel **Socket.IO** (namespace `/chat`, adapter Redis),
> auth au handshake JWT, anti-fuite numéros + e-mails, émission par destinataire
> ([docs/SECURITE.md](docs/SECURITE.md) § 8).
> Rappel M6 : **grand livre append-only en partie double**, machine à états de
> séquestre verrouillée (`SELECT … FOR UPDATE`), **webhooks de paiement signés HMAC**
> + déduplication, séquestre **location et vente** (flux distincts), simulateur Mobile
> Money pleinement fonctionnel ([docs/SECURITE.md](docs/SECURITE.md) § 7). Rappel M5 :
> limitation de débit Redis, verrou anti-bruteforce, garde-fou de configuration,
> filtre d'exception global, session web en cookie `httpOnly` + CSRF, conteneurs
> non-root, CI de sécurité. Rappel M4 : catalogue **location et vente**, **baromètre
> du marché** (`/barometre`). Rappel M3 : assistant budget, recherches sauvegardées +
> alertes, notifications. Rappel M2 : annonces, rattachement souple, photos
> filigranées, modération. Socle M0/M1 inchangé.
> Écrans web : `/annonces`, `/barometre`, `/services`, `/assistant-budget`, `/aide`,
> `/tarifs`, `/transparence`, `/compte/annonces*` (dont promotion), `/compte/recherches*`,
> `/compte/sequestres*`, `/compte/messages*`, `/compte/services*`, `/compte/support*`,
> `/compte/score`, `/compte/recus*`, `/admin` (tableau de bord), `/admin/sequestres`,
> `/admin/support`, `/admin/services`, `/admin/pack-vente`, `/admin/tarifs`,
> `/admin/recus`, `/notifications`.
> Application mobile : `apps/mobile` (Expo). Écrans : Rechercher, détail
> d'annonce, Mes séquestres + détail, Messagerie + fil, Alertes, Compte,
> connexion / inscription.
> Suite : traiter `docs/CORRECTIONS-A-FAIRE.md` (reste : C3, finitions non
> bloquantes de C5/C7), évolutions § 18–21 du cahier des charges (le paiement
> Mobile Money réel est déjà branché via CinetPay, voir plus haut).
> Voir [docs/RAPPORT.md](docs/RAPPORT.md),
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

| Compte                           | Rôle                                                                                                                                                                        |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Locataire**                    | Recherche, assistant budget, chat sécurisé, paiement via séquestre, paiement du loyer, restitution de caution, monbail Score.                                               |
| **Propriétaire** (particulier)   | Publication de ses biens (vérifiés), gestion locative simple, réception des fonds via séquestre.                                                                            |
| **Gestionnaire / Agence agréée** | Portefeuille multi-mandats, encaissement et reversement centralisés, comptabilité, multi-agents, API. Onboarding entreprise (RCCM + agrément Ministère de la Construction). |

Marché initial : **Grand Abidjan**, logements résidentiels à louer.

## Fonctionnalités cœur

- **Authentification et KYC** — rôles Bailleur / Locataire / Gestionnaire / Admin ;
  pièce d'identité + selfie _liveness_ + preuve Mobile Money ; vérification de
  propriété graduée, avec option **visite terrain** par un agent assermenté.
  **Mot de passe oublié** : code OTP par SMS ou lien par e-mail, jeton à usage
  unique, toutes les sessions coupées après réinitialisation.
- **Séquestre anti-fraude** — machine à états : annonce → paiement en séquestre
  (Mobile Money) → confirmation d'entrée dans les lieux → libération de l'avance au
  bailleur **ou** remboursement du locataire.
- **Gestion de la caution** — conservée par monbail toute la durée du bail, état des
  lieux numérique contradictoire, restitution arbitrée sous 72 h.
- **Catalogue complet** — location **et** vente ; logements (studios → villas,
  maisons, cours communes), terrains / parcelles, locaux commerciaux (magasins,
  entrepôts). Plafonds loi n°2019-576 pour le seul bail d'habitation ; bail
  commercial à montants libres ; référence foncière exigée pour toute vente.
- **Localisation par carte** — au dépôt d'annonce, le bailleur place un repère sur
  une carte (OpenStreetMap) ou colle un lien Google Maps (`POST /geo/resoudre`
  convertit le lien, y compris les liens raccourcis `maps.app.goo.gl`, en
  coordonnées) — plus de latitude / longitude à saisir à la main.
- **Meublé courte durée** — location à la nuitée (type hôtel) : tarif journée /
  demi-journée, remise séjour prolongé, règlement intérieur, heures d'arrivée /
  départ, **sans caution**. Calendrier de disponibilité, demande → acceptation
  de l'hôte → séquestre dédié ; fonds versés à l'hôte 24 h après l'arrivée
  confirmée. Trois politiques d'annulation au choix de l'hôte.
- **Dépôt d'annonce guidé** — assistant multi-étapes qui s'adapte à la nature du
  bien : le choix « louer / vendre / courte durée × logement / terrain / local »
  reconfigure les champs, les règles (plafonds loi 2019-576, référence foncière,
  meublé) et le récapitulatif. Piloté par un descripteur du domaine, partagé avec
  le formulaire de modification.
- **Assistant budget intelligent** — correspondances exactes ou approchantes (± 10 %),
  loyer soutenable calculé à partir du revenu, suggestion de colocation.
- **Baromètre du marché** — loyer et prix de vente au m² (médian / moyen) par commune
  et type de bien, agrégat recalculé chaque nuit.
- **Prix suggéré** — au dépôt d'une annonce, un loyer / prix conseillé **déterministe**
  tiré du baromètre (quartier exact si l'échantillon suffit), avec fourchette et
  positionnement du prix saisi. Indicatif, jamais bloquant.
- **Chat sécurisé** — messagerie temps réel (WebSocket), numéros personnels masqués,
  détection des tentatives de contournement, alertes anti-arnaque contextuelles.
- **Services à l'emménagement** — déménagement et ménage auprès de prestataires
  référencés ; estimation **déterministe** (barème fixe selon le gabarit du logement),
  demande qualifiée par l'équipe monbail avec devis ferme, planification et avis.
  Étape 1 : capture d'intérêt, sans paiement plateforme.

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
- **Anti-photos volées** — hachage perceptuel + _reverse image search_ + photos de
  vérification prises via la caméra in-app + filigrane.
- **Réseau d'agents vérificateurs salariés** — affectation aléatoire, double contrôle
  sur échantillon, séparation vérificateur/valideur (anti-corruption).
- **Chat anti-fuite** — masquage des numéros, détection (texte + OCR), numéro
  **WhatsApp proxy monbail** pour absorber le canal de fuite plutôt que le combattre.
- **Plafonds légaux appliqués** — refus des annonces au-delà de 2 mois d'avance +
  2 mois de caution (loi n°2019-576).
- **Fonds de garantie monbail** — rend crédibles les promesses de remboursement ;
  subrogation contre le fraudeur grâce au KYC fort.
- **Recours internalisé** — arbitrage au barème, _blacklist_, dossier de preuve
  exportable, signalement aux opérateurs Mobile Money.

### Durcissement technique (M5)

- **Authentification** — argon2id, refresh tokens opaques hachés à rotation +
  détection de réutilisation, verrou anti-bruteforce par compte **et** par IP,
  session web en cookie `httpOnly` + `SameSite=Strict` + CSRF en double soumission.
  Réinitialisation de mot de passe anti-énumération (OTP SMS / lien e-mail, secrets
  hachés, un seul jeton actif, rotation de toutes les sessions au succès —
  voir `docs/SECURITE.md` § 12).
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

### Flux d'argent (M6)

- **Grand livre en partie double** (`LedgerEntry`) — append-only (aucun `UPDATE`,
  aucun `DELETE`), Σ débit = Σ crédit refusé avant écriture et surveillé par un
  contrôle d'intégrité (`GET /admin/escrow/integrite` + cron).
- **Machine à états de séquestre** — location et vente, transitions serveur
  uniquement, chacune dans une transaction avec `SELECT … FOR UPDATE` : pas de
  double-libération ni de double-remboursement sous course.
- **Webhooks de paiement** — signature HMAC-SHA256 sur le corps brut + fenêtre de
  fraîcheur (anti-rejeu) + déduplication persistante (`PaymentEvent.providerEventId`)
  - exécution unique (`IdempotencyService`) ; route publique authentifiée par la
    seule signature.
- **Intégrité des montants** — recalculés serveur ; un webhook qui annonce un
  montant divergent met la transaction en revue sans la faire avancer.
- **Simulateur Mobile Money** pleinement fonctionnel : émet un vrai webhook signé,
  même chemin de vérification qu'un PSP réel (CinetPay / Bizao : mêmes contrats).

### Chat temps réel (M7)

- **Socket.IO** namespace `/chat`, adapter **Redis** (diffusion multi-instances).
- **Auth au handshake** — access token JWT vérifié par un middleware qui bloque la
  connexion tant qu'il n'est pas validé ; jeton invalide → socket refusé.
- **REST = seule voie d'écriture** ; le WebSocket ne fait que diffuser
  (`message:new` par destinataire, `message:read`, `conversation:typing`).
- **Anti-fuite** — `analyserMessageChat` masque numéros **et** e-mails (même
  obfusqués) à l'écriture ; l'expéditeur revoit son texte, l'autre la version
  masquée ; le corps original est conservé pour la modération.
- **Signalement** — un message trop insistant ouvre un `analytics.fraud_signal` et
  alerte les administrateurs.
- **Pièces jointes** privées (`CHAT_ATTACHMENT`), lecture par URL signée GET.

### Confiance & support (M8)

- **Centre d'aide** — articles Markdown (rendu maison, sans `dangerouslySetInnerHTML`),
  CRUD admin ; `/aide`, `/aide/:slug`.
- **Support** — tickets avec fil usager ↔ agent, **notes internes** invisibles de
  l'usager, priorité / statut / assignation, liens WhatsApp + téléphone.
- **Médiation** — `DisputeMessage` adossé au litige de séquestre ; premier message
  → litige `INSTRUCTION` ; coordonnées masquées comme dans le chat ; l'arbitrage
  M6 reste la seule voie de règlement.
- **monbail Score** — réputation portable **déterministe** (base 50, bornes 0–100,
  poids fixes, plafonds par motif). `ScoreEvent` append-only, idempotent sur
  `(userId, factKey)`. Indicatif, jamais bloquant. `/compte/score` explique le
  score ligne à ligne.
- **Séparation des pouvoirs** — `NonAdminGuard` : un compte `ADMIN` ne peut ni
  réserver, ni acheter, ni contacter un bailleur (pas d'auto-arbitrage).
- **Transparence** — `/transparence` : agrégats publics arrondis, rien d'individuel.
- **Tableau de bord modération** — `/admin` : KYC, agréments, annonces,
  signalements, litiges, tickets, transactions en revue, intégrité du grand livre.

### Monétisation (M9)

- **Publier et chercher = gratuits.** Revenus = commission de séquestre (visible
  sur `/tarifs`) + options facultatives.
- **Boosts d'annonce** — 3 offres, paiement Mobile Money à l'avance, remontée en
  tête de recherche + badge « ★ En avant », expiration automatique (`@Interval`).
- **Pack vente sécurisée** — vérif du titre foncier + photos pro (workflow admin)
  + mise en avant 14 j incluse.
- **Reçus** — numérotés (`REC-2026-00001`), HT / TVA / TTC, imprimables ; émis
  pour chaque commission de séquestre, boost et pack. `emit` idempotent.
- **Barème `PricingConfig`** — éditable par un admin sans redéploiement
  (`PATCH /admin/tarifs`).
- Les encaissements passent par le **même webhook signé** que le séquestre et
  s'écrivent au **grand livre** (`PSP → COMMISSION_MONBAIL`).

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

Dès le MVP, la base isole un schéma PostgreSQL **`analytics`** séparé, _append-only_ et
**sans donnée personnelle** (identifiants hachés et salés), alimenté de façon
asynchrone. Il constitue le socle d'un futur moteur de prix dynamique, d'appariement
intelligent et d'anti-fraude prédictif — sans jamais exposer les données nominatives
au pipeline d'entraînement. Détail :
[docs/SOUVERAINETE-DONNEES.md](docs/SOUVERAINETE-DONNEES.md).

## Stack technique _(validée — jalon M0)_

| Couche           | Choix                                                                     | Justification courte                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend          | **NestJS** (Node.js / TypeScript)                                         | WebSocket de première classe pour le chat + adapter Redis ; modules/DI/guards adaptés à une machine à états financière auditable ; langage unique avec le front. |
| Base de données  | **PostgreSQL** + **Redis**                                                | Relationnel pour comptes/annonces/transactions/baromètre ; Redis pour sessions chat, présence, cache, files BullMQ.                                              |
| Web              | **Next.js** (TypeScript) + Tailwind CSS + Radix + framer-motion           | Responsive PC/smartphone, rendu serveur pour le référencement ; charte « Silent Luxury » (jetons de design, primitives Radix, animations liquides).               |
| Mobile natif     | **React Native (Expo)**                                                   | Partage TS + validation + client d'API avec le web via monorepo ; caméra in-app, push, biométrie, hors-ligne.                                                    |
| Monorepo         | **pnpm workspaces + Turborepo**                                           | `apps/` (api, web, mobile, admin) + `packages/` (domain, api-client, ui, config).                                                                                |
| Stockage images  | **S3-compatible** (MinIO en local)                                        | Filigrane + compression multi-résolutions via worker.                                                                                                            |
| Paiement         | Interface `PaymentProvider` + **simulateur** + **CinetPay** (encaissements *et* versements sortants via l'API Transfer) | Prestataire choisi par `PAYMENT_PROVIDER`, sans toucher à la machine à états ; Bizao branchable sur le même contrat.                                              |
| Conteneurisation | **Docker** multi-étapes + `docker-compose`                                | PostgreSQL, Redis, MinIO, API, Web ; healthchecks DB ; cible de déploiement **VPS unique**.                                                                      |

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

### Application mobile (Expo)

L'app mobile n'est pas conteneurisée : le serveur de développement Expo tourne
sur le poste. API + base doivent être lancées à part (voir ci-dessus).

```bash
pnpm --filter @monbail/mobile start   # QR code → Expo Go ; touche « a » pour Android
```

Sur un appareil réel ou un émulateur Android, renseigner l'URL de l'API
joignable depuis l'appareil : `apps/mobile/.env` → `EXPO_PUBLIC_API_URL=http://<IP-LAN>:3001/api`
(par défaut, l'app tente de la déduire de l'hôte Metro). Détails :
[apps/mobile/README.md](apps/mobile/README.md).

### Comptes de démonstration (après `db:seed`)

| Rôle         | Téléphone        | Mot de passe | KYC     |
| ------------ | ---------------- | ------------ | ------- |
| Admin        | `+2250700000000` | `monbail123` | vérifié |
| Propriétaire | `+2250101010101` | `monbail123` | vérifié |
| Locataire    | `+2250202020202` | `monbail123` | vérifié |

Un nouveau compte créé via `/inscription` démarre au statut KYC _non vérifié_ : le
parcours `Mon compte › Vérifier mon identité` permet de le faire passer _en cours_,
puis l'admin le valide depuis `Administration › Vérifications KYC`.

### Parcours & routes livrés (M1 → M12)

Le client **mobile** (`apps/mobile`, M12) consomme les mêmes routes API. Il
couvre : Auth, Annonces (public), Assistant budget, Séquestre location,
Messagerie (+ WebSocket), Notifications, Profil — écrans `Rechercher`,
`annonce/:id`, `Séquestres` + `sequestre/:id`, `Messages` + `conversation/:id`,
`Alertes`, `Compte`, `connexion` / `inscription` / `mot-de-passe-oublie`.

| Domaine                 | API (`/api/…`)                                                                                                                                                                                    | Web                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Auth                    | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `POST /auth/change-password`, `GET /auth/me`, `GET /auth/csrf`, `POST /auth/mot-de-passe/{oublie,otp,reinitialiser}`       | `/inscription`, `/connexion`, `/compte/mot-de-passe`, `/mot-de-passe-oublie`     |
| Profil                  | `GET /users/me`, `PATCH /users/me`, `GET /users/:id`                                                                                                                                              | `/compte`, `/compte/profil`                                                      |
| Uploads                 | `POST /uploads/sign` (URL signée MinIO, upload direct navigateur → stockage)                                                                                                                      | —                                                                                |
| KYC                     | `GET /kyc/me`, `POST /kyc/submit`, `GET /kyc/pending` _(admin)_, `GET /kyc/:userId` _(admin)_, `POST /kyc/decisions` _(admin)_                                                                    | `/compte/verification`, `/admin/kyc`                                             |
| Agences                 | `POST /organisations/onboarding`, `GET /organisations/mine`, `GET /organisations/pending` _(admin)_, `POST /organisations/:id/decisions` _(admin)_                                                | `/compte/agence`, `/admin/agences`                                               |
| Annonces (bailleur)     | `POST /listings`, `PATCH /listings/:id`, `POST /listings/:id/resoumettre`, `POST /listings/:id/retirer`, `GET /listings/mine`, `GET /listings/mine/:id`                                           | `/compte/annonces`, `/compte/annonces/nouvelle`, `/compte/annonces/:id/modifier` |
| Géolocalisation         | `POST /geo/resoudre` (lien Google Maps ou coordonnées collées → `{lat,lng}` ; suit les liens raccourcis côté serveur, garde SSRF)                                                                 | carte de `/compte/annonces/nouvelle`, aperçu sur `/annonces/:id`                  |
| Courte durée            | `POST /reservations/devis`, `GET /reservations/annonces/:id/disponibilite` _(publics)_, `POST /reservations`, `POST /reservations/{decision,financer,confirmer-arrivee,annuler,litige}`, `GET /reservations/:id`, `POST /admin/reservations/{arbitrer,relancer-liberation}` | `/compte/reservations`, panneau de réservation sur `/annonces/:id`               |
| Annonces (public)       | `GET /listings` (filtres `transactionType` / `categorie` / budget ± 10 % / `prixMin`-`prixMax`), `GET /listings/:id`, `POST /listings/:id/signalements`                                           | `/annonces` (onglets location/vente), `/annonces/:id`                            |
| Modération              | `GET /admin/listings/pending`, `GET /admin/listings/:id`, `POST /admin/listings/:id/moderation`                                                                                                   | `/admin/annonces`                                                                |
| Assistant budget        | `GET /recherche/assistant-budget` (exact + approchant ± 10 %), `GET /recherche/soutenabilite` (règle du tiers + colocation)                                                                       | `/assistant-budget`                                                              |
| Baromètre               | `GET /barometre` (synthèse commune + détail type, location/vente), `POST /barometre/recalculer` _(admin)_                                                                                         | `/barometre`                                                                     |
| Prix suggéré (M10)      | `GET /barometre/prix-suggere` (loyer/prix conseillé déterministe : quartier → commune+type → catégorie → commune) _(bailleur/gestion/admin)_                                                       | panneau « prix du marché » dans `/compte/annonces/nouvelle` et `…/:id/modifier`  |
| Recherches sauvegardées | `GET/POST/PATCH/DELETE /recherche/sauvegardees`, `GET /recherche/sauvegardees/:id/resultats`, `POST /recherche/alertes/executer` _(admin)_                                                        | `/compte/recherches`, `/compte/recherches/:id`                                   |
| Notifications           | `GET /notifications`, `POST /notifications/:id/lu`, `POST /notifications/tout-lu`                                                                                                                 | `/notifications`                                                                 |
| Séquestre location      | `POST /escrow`, `GET /escrow`, `GET /escrow/:id`, `POST /escrow/financer`, `POST /escrow/confirmer-entree`, `POST /escrow/litige`                                                                 | `/compte/sequestres`, `/compte/sequestres/:id`                                   |
| Séquestre vente         | `POST /sequestre-vente`, `GET /sequestre-vente`, `GET /sequestre-vente/:id`, `POST /sequestre-vente/arrhes`, `/compromis`, `/annuler`                                                             | `/compte/sequestres/vente/:id`                                                   |
| Séquestre (admin)       | `GET /admin/escrow`, `GET /admin/escrow/ventes`, `GET /admin/escrow/integrite`, `POST /admin/escrow/arbitrer`, `POST /admin/escrow/ventes/acte-notarie`, `POST /admin/escrow/relancer-settlement` | `/admin/sequestres`                                                              |
| Webhooks paiement       | `POST /webhooks/paiement/:provider` _(public — signature HMAC)_                                                                                                                                   | —                                                                                |
| Messagerie              | `GET /chat/conversations`, `POST /chat/conversations`, `GET /chat/conversations/:id` (curseur `before=`), `POST /chat/conversations/:id/messages`, `POST /chat/conversations/:id/lu` ; WebSocket namespace `/chat` (`message:new`, `message:read`, `conversation:typing`) | `/compte/messages`, `/compte/messages/:id`                                       |
| Centre d'aide           | `GET /aide`, `GET /aide/:slug` _(public)_ ; `GET/PUT/DELETE /admin/aide`                                                                                                                                                                                                     | `/aide`, `/aide/:slug`, `/aide/contact`                                          |
| Support                 | `GET /support/contact` _(public)_, `POST/GET /support/tickets`, `GET /support/tickets/:id`, `POST /support/tickets/:id/messages` ; `GET/POST /admin/support[/:id]`                                                                                                             | `/compte/support`, `/compte/support/:id`, `/admin/support`                       |
| Médiation des litiges   | `GET/POST /escrow/:id/mediation`, `GET/POST /admin/escrow/litiges/:id/mediation`                                                                                                                                                                                             | panneau dans `/compte/sequestres/:id` et `/admin/sequestres`                     |
| monbail Score           | `GET /compte/score`, `GET /admin/score/:userId`, `POST /admin/score/:userId/ajustement`                                                                                                                                                                                      | `/compte/score`                                                                  |
| Confiance (public/admin)| `GET /transparence` _(public)_, `GET /admin/tableau-de-bord`                                                                                                                                                                                                                 | `/transparence`, `/admin`                                                        |
| Tarifs                  | `GET /tarifs` _(public)_, `GET/PATCH /admin/tarifs`                                                                                                                                                                                                                           | `/tarifs`, `/admin/tarifs`                                                        |
| Boosts d'annonce        | `GET /boosts/offres` _(public)_, `POST /listings/:id/boost`, `GET /compte/boosts`, `GET /admin/boosts`                                                                                                                                                                         | `/compte/annonces/:id`                                                            |
| Pack vente sécurisée    | `POST /listings/:id/pack-vente`, `GET /listings/:id/pack-vente`, `GET /admin/pack-vente`, `POST /admin/pack-vente/:id/taches`                                                                                                                                                   | `/compte/annonces/:id`, `/admin/pack-vente`                                       |
| Reçus                   | `GET /compte/recus`, `GET /compte/recus/:id`, `GET /admin/recus`                                                                                                                                                                                                              | `/compte/recus`, `/compte/recus/:id`, `/admin/recus`                              |
| Services (M11)          | `GET /services/offres`, `GET /services/prestataires`, `POST /services/estimation` _(public)_ ; `POST/GET /services/demandes`, `GET /services/demandes/:id`, `POST /services/demandes/:id/annuler`, `POST /services/demandes/:id/avis` ; `GET/POST /admin/services/demandes[/:id]`, `GET/POST /admin/services/prestataires[/:id]` | `/services`, `/services/demande`, `/compte/services`, `/compte/services/:id`, `/admin/services` |

Sécurité : mots de passe **argon2id**, refresh tokens opaques stockés hachés (SHA-256 +
poivre) avec **rotation** et détection de réutilisation, IP/empreintes **pseudonymisées**
avant journalisation, pièces KYC **et photos d'annonces originales** servies uniquement
via URL signées à durée limitée (seule la version filigranée des photos est publique).
Depuis M5 : session web en cookie `httpOnly` + CSRF, limitation de débit Redis, verrou
anti-bruteforce, filtre d'exception étanche, conteneurs non-root. Depuis M6 : grand
livre append-only équilibré, séquestre verrouillé (`SELECT … FOR UPDATE`), webhooks de
paiement signés HMAC + anti-rejeu + déduplication, montants recalculés serveur. Depuis
M7 : chat authentifié au handshake WebSocket, masquage des numéros et e-mails à
l'écriture, émission temps réel par destinataire. Depuis M8 : `NonAdminGuard`
(l'admin ne peut pas transiger), monbail Score append-only et idempotent, masquage
anti-fuite résistant au leetspeak. Depuis M9 : encaissements de monétisation par
webhook signé + grand livre, reçus numérotés immuables, barème borné.
Voir [docs/SECURITE.md](docs/SECURITE.md).

**Tests** : `pnpm test` lance les tests unitaires (`vitest`) du domaine et de
l'API. Les **tests end-to-end** vivent dans [tests/e2e/](tests/e2e/) (un script
par jalon, en boîte noire contre `docker compose`) : `tests/e2e/run.sh` avec la
stack démarrée et ensemencée. La CI rejoue les deux (`quality` + `e2e`).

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
enregistré (loyer _ou_ prix, ramené au m²). Un `@Cron` quotidien agrège ces points en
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
