# monbail — Analyse de risques & registre des contre-mesures

> Document de cadrage métier. Il recense de façon exhaustive les failles **terrain**
> (réalités ivoiriennes, arnaques immobilières abidjanaises, rapport des utilisateurs
> au numérique) et les failles **business** (monétisation, contournement de la
> plateforme). Chaque faille porte un identifiant et une contre-mesure traçable,
> reprise dans le [cahier des charges](./CAHIER-DES-CHARGES.md) et le
> [README](../README.md).
>
> Dernière révision : 2026-08-27.

## Conventions

- `FT-xx` : Faille Terrain — liée au contexte, aux comportements, aux fraudes.
- `FB-xx` : Faille Business — liée au modèle économique et au contournement.
- **Couverture visée** : `Structurelle` (la faille devient impossible ou sans intérêt),
  `Forte` (dissuasion + détection + recours), `Atténuée` (réduction du risque résiduel).
- Aucune contre-mesure n'est « 100 % » prise isolément : la cible est une **défense en
  profondeur** où plusieurs couches se recoupent, adossée à un **Fonds de garantie
  monbail** qui rend les promesses de remboursement crédibles.

---

## Partie A — Failles terrain (Côte d'Ivoire / Abidjan)

### A.1 Fraudes sur l'identité et la propriété

| ID | Faille | Mécanisme observé à Abidjan | Impact | Contre-mesure | Couverture |
|----|--------|------------------------------|--------|---------------|------------|
| FT-01 | **Faux bailleur / usurpation** | Un tiers (parent, gardien, voisin, ancien locataire) loue un bien qu'il ne possède pas, fait visiter, encaisse avance + caution, disparaît. | Perte sèche de 4 à 10 mois de loyer pour le locataire. | KYC fort (CNI/passeport + selfie *liveness* + n° Mobile Money **nominatif**) ; **concordance nom compte = nom pièce = nom titre de propriété = nom compte Mobile Money** ; visite terrain d'un agent assermenté qui constate la détention des clés et la reconnaissance par le voisinage (chef de quartier / gardien) ; séquestre : l'avance n'est jamais versée en direct. | Structurelle |
| FT-02 | **Titres de propriété falsifiés** | Faux ACD, fausse lettre d'attribution, faux titre foncier, faux mandat de gestion. | Bien inexistant ou appartenant à un tiers ; locataire expulsable. | Typologie foncière explicite (Titre foncier / ACD / lettre d'attribution / attestation villageoise) ; contrôle de cohérence documentaire ; vérification du numéro de titre auprès de la Conservation foncière quand c'est possible ; badge de confiance **gradué** (voir §Solutions) ; déclaration sur l'honneur opposable liée au KYC (recours civil et pénal possible). | Forte |
| FT-03 | **Bien en litige / indivision successorale** | « Bien de famille » loué par un seul héritier ; un autre héritier expulse le locataire. | Expulsion en cours de bail, perte de la caution et des aménagements. | Question obligatoire « bien en indivision ? » + demande de l'accord écrit des indivisaires ; **signalement communautaire** (« je conteste cette annonce ») avec gel de l'annonce et arbitrage ; en cas de litige avéré non déclaré : remboursement du locataire par le Fonds de garantie, recours de monbail contre le bailleur (KYC fort). | Forte |
| FT-04 | **Photos volées / annonce fictive** | Photos reprises de Facebook, d'autres sites ou d'annonces anciennes ; bien inexistant ou très différent. | Frais de visite payés dans le vide, perte de temps, mise en confiance pour une arnaque ultérieure. | *Perceptual hashing* (pHash) sur toute la base + *reverse image search* au dépôt ; **photos de vérification prises exclusivement via la caméra in-app** (horodatées, géotaguées, pas d'import galerie pour la validation) ; filigrane monbail + identifiant d'annonce sur chaque image publiée. | Forte |
| FT-05 | **CNI empruntée / KYC de complaisance** | Utilisation de la pièce d'un proche ; pièces périmées (délais ONECI) ; multi-SIM. | Comptes non imputables, fraude sans recours. | Selfie *liveness* comparé à la photo de la pièce ; **preuve Mobile Money** (le compte MM est nominatif chez l'opérateur — signal d'identité souvent plus fiable que la CNI) ; unicité 1 personne = 1 compte (empreinte pièce + n° MM + appareil) ; ré-vérification périodique. | Forte |

### A.2 Fraudes sur la transaction

| ID | Faille | Mécanisme | Impact | Contre-mesure | Couverture |
|----|--------|-----------|--------|---------------|------------|
| FT-06 | **Arnaque à l'avance (« encaisse et disparaît »)** | Le bailleur (vrai ou faux) demande l'avance + caution avant remise des clés, puis coupe le contact. | Perte de 4 à 10 mois de loyer. | **Séquestre obligatoire** pour la 1re transaction ; fonds libérés au bailleur **uniquement après confirmation d'entrée dans les lieux par le locataire** + délai de rétractation ; remboursement automatique si clés non remises / bien non conforme. | Structurelle |
| FT-07 | **Double / triple location** | Le même bien est loué le même jour à plusieurs candidats, chacun payant l'avance. | Plusieurs victimes par bien. | Un bien = **une géolocalisation + un numéro de compteur CIE/SODECI** ; blocage si deux annonces pointent le même point ; une seule transaction de séquestre active par bien ; passage à l'état `RÉSERVÉ` dès la mise sous séquestre. | Structurelle |
| FT-08 | **Caution jamais restituée en fin de bail** | À la sortie, le bailleur invente des dégradations ou devient injoignable et garde 2–3 mois de caution. | Problème n°1 des locataires ivoiriens ; quasi aucun recours réel. | **La caution est conservée par monbail** pendant toute la durée du bail (jamais versée au bailleur) ; **état des lieux numérique contradictoire** (photos datées entrée vs sortie) ; arbitrage monbail au barème ; restitution automatique de la part non contestée sous 72 h. | Structurelle |
| FT-09 | **Avance/caution abusives** | Demande de 6 mois d'avance + 3 de caution, au-delà du plafond légal (loi n°2019-576 : caution ≤ 2 mois). | Barrière financière, précarité, illégalité banalisée. | La plateforme **refuse à la publication** toute annonce > 2 mois d'avance + 2 mois de caution ; argument marketing « monbail respecte la loi » ; barème rappelé dans le bail généré. | Structurelle |
| FT-10 | **Arnaque à distance (diaspora)** | « Payez d'abord par Western Union / Mobile Money, j'envoie les clés. » Prix gonflés pour les Ivoiriens de l'étranger. | Cible à fort pouvoir d'achat, pertes élevées, aucune présence sur place. | **Mode diaspora** : visite par procuration en visio par un agent monbail, séquestre en devise, double validation renforcée ; baromètre des loyers affiché pour objectiver le prix ; interdiction stricte de tout paiement hors séquestre (bandeaux d'alerte). | Forte |
| FT-11 | **Chargeback / annulation Mobile Money après service** | Le payeur conteste ou annule la transaction MM une fois le service rendu. | Perte pour le bailleur ou pour monbail. | Séquestre = fonds **confirmés et irrévocables** avant tout déblocage ; délai de *settlement* opérateur respecté avant passage à `FONDS_SÉCURISÉS` ; réconciliation quotidienne ; liste de refus des comptes litigieux. | Forte |

### A.3 Fraudes des intermédiaires

| ID | Faille | Mécanisme | Impact | Contre-mesure | Couverture |
|----|--------|-----------|--------|---------------|------------|
| FT-12 | **Démarcheur informel** | Intermédiaire non agréé qui multiplie les frais de visite (1 000–2 000 FCFA), fait visiter des biens indisponibles, encaisse de faux « frais de dossier ». | Coûts en cascade, biens fantômes, aucune garantie. | Le **frais de mise en relation monbail** (§FB-02) remplace et encadre le frais de démarcheur, à tarif de marché, tracé, remboursable si le bien est indisponible ; seuls Bailleur vérifié et Agence agréée peuvent publier. | Structurelle |
| FT-13 | **Agence fantôme** | Fausse agence, local loué quelques semaines, encaisse des dizaines de dossiers puis ferme. | Fraude de masse. | Compte Gestionnaire conditionné à **RCCM + agrément Ministère de la Construction + carte professionnelle + attestation fiscale** ; audit périodique ; *mystery shopping* ; caution professionnelle bloquée ; publication du taux de litige de chaque agence. | Forte |
| FT-14 | **Agent qui garde l'avance** | L'agent d'une vraie agence encaisse pour le compte du bailleur et ne reverse pas (ou partiellement). | Litige bailleur/agence, locataire pris en otage. | **Reversement centralisé par monbail** (l'agent ne touche jamais les fonds) ; comptabilité par mandat ; rapprochement automatique ; RBAC agence (un agent ne voit que ses mandats). | Structurelle |
| FT-15 | **Corruption de l'agent vérificateur** | L'agent terrain est soudoyé pour valider un faux bien ou un faux titre. | La vérification perd toute valeur. | Agents **salariés** (jamais payés à l'acte) ; **affectation aléatoire** et rotation géographique ; géolocalisation + photos horodatées obligatoires ; **double contrôle sur échantillon aléatoire** ; séparation vérificateur / valideur ; *mystery checks* ; notation des agents et sanctions. | Forte |

### A.4 Réalités numériques et comportementales

| ID | Faille | Réalité | Impact | Contre-mesure | Couverture |
|----|--------|---------|--------|---------------|------------|
| FT-16 | **Fuite vers WhatsApp** | Dès qu'un numéro circule, les parties basculent sur WhatsApp et quittent la plateforme. | Perte du lien, du séquestre, de la protection et de la commission. | Coordonnées **masquées** jusqu'au paiement de la mise en relation ; détection des numéros dans le chat (chiffres en lettres, « zéro sept… », images de numéros via OCR) ; **numéro WhatsApp proxy monbail** (API WhatsApp Business) proposé à ceux qui insistent : on absorbe le canal au lieu de le combattre, la conversation reste tracée et le séquestre préservé. | Forte |
| FT-17 | **Méfiance du paiement en ligne** | Culture du cash, faible bancarisation (~20–25 %), peur d'être arnaqué par la plateforme elle-même. Wave a habitué le marché à des frais quasi nuls. | Rejet du séquestre, abandon du parcours. | Paiement **100 % Mobile Money** (Orange/MTN/Moov/Wave), jamais de carte obligatoire ; explication pas-à-pas ; **garantie de remboursement affichée** ; frais faibles et lisibles ; reçu Mobile Money + quittance à chaque étape ; option de retrait cash du remboursement chez l'opérateur. | Atténuée |
| FT-18 | **Alphabétisation numérique variable** | Difficulté avec les formulaires longs, les PDF, la lecture de contrats ; aisance WhatsApp > app. | Abandon, erreurs, vulnérabilité accrue aux arnaques. | UX ultra-simplifiée, gros boutons, parcours guidé étape par étape ; **onboarding audio / vocal** en français accessible ; résumé du bail en langage clair ; **assistance humaine** : support WhatsApp officiel vérifié + kiosques monbail dans les grands marchés/communes. | Atténuée |
| FT-19 | **Numéros et appareils changeants** | Perte de puce, multi-SIM, partage d'un téléphone entre plusieurs personnes. | Comptes perdus, doublons, usurpation. | Identité ancrée sur pièce + **preuve Mobile Money** + e-mail optionnel + question de sécurité ; récupération de compte assistée par le support avec re-vérification ; empreinte d'appareil informative, non bloquante. | Atténuée |
| FT-20 | **Faible recours juridique** | Lenteur et coût des tribunaux, corruption perçue ; préférence pour l'arrangement, la pression communautaire ou l'abandon. | Les fraudeurs agissent en quasi-impunité. | monbail **internalise le recours** : séquestre + Fonds de garantie + arbitrage au barème + *blacklist* + signalement aux opérateurs MM ; partenariats huissiers/avocats pour les gros litiges ; dossier de preuve exportable (KYC, chat, paiements, états des lieux) prêt pour la justice. | Forte |
| FT-21 | **Adressage physique flou** | Repérage par quartier et points de repère (« près de la pharmacie X »), pas d'adresse normalisée partout. | Biens introuvables, doublons, litiges de localisation. | Saisie **carte + point GPS obligatoire** + description de repères + commune/quartier normalisés ; le point GPS sert de clé anti-doublon (FT-07) et de base au baromètre. | Atténuée |
| FT-22 | **Connectivité dégradée / data chère / délestage** | Coupures réseau et électricité (délestage 2024–2025), data coûteuse, zones mal couvertes. | Parcours interrompus, paiements incertains, perte de confiance. | Applications en **mode économie de données** (images légères multi-résolutions, cache agressif, reprise de parcours) ; **notifications critiques par SMS/USSD** (paiement reçu, visite confirmée, fonds libérés) indépendantes de la data ; idempotence de tous les paiements. | Atténuée |
| FT-23 | **Incivisme / non-respect des règles** | Rendez-vous non honorés, retards de paiement chroniques, dégradations, contournement de toute règle perçue comme contraignante. | Coûts pour les parties honnêtes, dégradation de la confiance. | **Réputation bilatérale** vérifiée (FT-24) ; monbail Score de paiement (FB-04) ; caution séquestrée (FT-08) ; pénalités de rendez-vous manqués ; relances automatiques et pénalités de retard prévues au bail. | Atténuée |
| FT-24 | **Absence de réputation fiable des acteurs** | Impossible de savoir si un bailleur ou un locataire est sérieux ; le bouche-à-oreille ne circule pas. | Sélection adverse, méfiance généralisée. | **Avis vérifiés uniquement après transaction séquestrée** ; badges « Bailleur vérifié », « Locataire fiable — N mois à l'heure » ; note des agences + taux de litige public ; historique consultable avant toute mise en relation. | Forte |

---

## Partie B — Failles business (monétisation & contournement)

### B.1 Le risque majeur : la désintermédiation

| ID | Faille | Mécanisme | Impact | Contre-mesure | Couverture |
|----|--------|-----------|--------|---------------|------------|
| FB-01 | **Contournement après mise en relation** | Les parties se rencontrent via monbail puis concluent hors plateforme pour éviter la commission. Aggravé en CI par la culture cash, WhatsApp et la faible valeur perçue après la mise en relation. Le bail étant une relation longue (1–3 ans), le lien est perdu durablement. | Érosion directe du chiffre d'affaires ; la plateforme finance l'acquisition sans capter la valeur. | **Bascule du modèle** : ne plus dépendre d'une commission unique à la mise en relation. Empiler : (1) frais de mise en relation faibles **payés tôt** (FB-02) ; (2) valeur **récurrente** via la gestion locative et la caution séquestrée qui rendent la sortie coûteuse (FB-03) ; (3) **actif portable** (monbail Score) que le contournement fait perdre (FB-04) ; (4) garantie de remboursement conditionnée au passage par le séquestre (FB-05) ; (5) détection comportementale + pénalités (FB-06) ; (6) incitations positives (FB-07). | Forte |
| FB-02 | **Grosse commission en fin de parcours = incitation maximale à fuir** | Plus la commission est prélevée tard et haut, plus les parties ont intérêt à sortir avant. | Taux de contournement élevé. | **Petit frais de déblocage de contact/visite** payé par le locataire (ordre de grandeur du frais de démarcheur déjà pratiqué, 1 000–2 000 FCFA), capté **avant** le point de fuite ; remboursable si le bien est indisponible ; commission de transaction réduite en conséquence. | Structurelle sur la capture précoce |
| FB-03 | **Pas d'ancrage après la signature** | Une fois le bail signé, plus aucune raison de revenir sur monbail. | Valeur vie client quasi nulle, pas de récurrence. | **Gestion locative comme produit d'ancrage** : monbail encaisse le loyer mensuel par Mobile Money, reverse automatiquement au bailleur, émet la quittance, relance le locataire, tient l'historique. Pour le bailleur : fin des relances, traçabilité fiscale. Pour le locataire : construction du monbail Score. **La caution reste chez monbail** toute la durée du bail. Sortir de la plateforme = perdre tout ça. | Forte |
| FB-04 | **Rien à perdre en contournant** | Sans actif rattaché au compte, le contournement est « gratuit ». | Aucun coût de sortie. | **monbail Score** : historique de bon payeur, portable et réutilisable pour la prochaine location (un locataire noté obtient plus vite un bien, un bailleur noté loue plus cher/plus vite). Réputation, badges et garanties ne s'accumulent **que** sur les transactions passées par la plateforme. | Forte |

### B.2 Autres failles de monétisation

| ID | Faille | Mécanisme | Impact | Contre-mesure | Couverture |
|----|--------|-----------|--------|---------------|------------|
| FB-05 | **Annonces « vitrine »** | Bailleurs/agences publient pour être trouvés puis traitent systématiquement ailleurs. | Coûts d'infrastructure et de modération sans revenu. | Coordonnées masquées (FT-16) ; **garantie de remboursement réservée aux transactions séquestrées** — un bailleur « vitrine » n'offre aucune protection, donc convertit mal ; déclassement dans le classement interne des annonces sans transaction ; quota d'annonces actives sans transaction. | Forte |
| FB-06 | **Faux « déjà loué »** | Le bien est marqué loué sur monbail mais continue d'être loué en direct. | Contournement masqué. | Détection : conversations actives puis passage brutal à `LOUÉ` sans séquestre ; demande de confirmation + pièce (bail, quittance) pour changer d'état ; relance du locataire supposé ; si récidive : suspension et perte de badge. | Atténuée |
| FB-07 | **Sous-déclaration du loyer** | Loyer déclaré 100 000 sur la plateforme, 150 000 encaissé en réalité, commission réduite d'autant. | Perte de revenu proportionnelle. | Croisement avec le **baromètre des loyers** (alerte si le prix déclaré est anormalement bas pour la zone/le type) ; en gestion locative, la commission porte sur le **flux réellement encaissé** par monbail ; contrôle lors de la visite terrain ; bail à loyer incohérent signalé. | Atténuée |
| FB-08 | **Comptes multiples** | Nouveau compte pour échapper à l'abonnement, à une mauvaise réputation ou à une suspension. | Contournement des règles et de la tarification. | Unicité 1 personne = 1 compte (empreinte pièce + n° Mobile Money nominatif + e-mail + appareil) ; un bien déjà vu sous un autre compte est signalé (pHash + GPS + compteur) ; ré-vérification KYC à intervalles. | Forte |
| FB-09 | **Fuite du contact dans le contenu** | Numéro glissé dans les photos, le pseudo, la description, en code. | Contournement dès la découverte de l'annonce. | OCR sur toutes les images au dépôt ; filtres texte (regex + modèle) sur titre/description/pseudo ; masquage automatique + avertissement + sanction graduée ; filigrane qui recouvre les zones à risque. | Forte |
| FB-10 | **Non-paiement de la commission** | Si le modèle repose sur la confiance post-transaction, la commission n'est jamais réglée. | Revenu théorique seulement. | La commission est **prélevée à la source dans le séquestre** (jamais facturée après coup) ; en gestion locative, prélèvement automatique sur le flux avant reversement. | Structurelle |
| FB-11 | **Agence agréée servant de façade** | Une vraie agence revend son accès à des démarcheurs informels. | Contournement de l'exigence d'agrément (FT-13). | Chaque agent nommément rattaché à l'agence avec KYC individuel ; responsabilité de l'agence sur ses agents inscrite au contrat ; audit du ratio mandats/agents ; taux de litige par agent ; résiliation de l'agrément monbail en cas d'abus. | Forte |
| FB-12 | **Concurrence des groupes Facebook / WhatsApp gratuits** | Groupes « Location Abidjan » de plusieurs dizaines de milliers de membres, gratuits. | Pression sur la valeur perçue et sur les prix. | La proposition de valeur n'est pas « la mise en relation » (gratuite ailleurs) mais **la sécurité de la transaction, la restitution de caution, le score et la gestion** — impossibles à obtenir dans un groupe. Communication centrée sur les cas d'arnaque évités. | Atténuée |

---

## Fonds de garantie monbail

Toutes les promesses de remboursement (FT-01, FT-03, FT-06, FT-08, FT-10) s'appuient
sur un **Fonds de garantie** alimenté par une fraction des commissions et des frais de
service. Règles : provisionnement cible en % de l'encours séquestré + caution ;
plafond d'indemnisation par dossier ; subrogation systématique de monbail dans les
droits de la victime contre le fraudeur (permise par le KYC fort) ; reporting mensuel
du ratio sinistres/primes au back-office. C'est la pièce qui rend la défense en
profondeur **économiquement soutenable**.

---

## Traçabilité

| Section du cahier des charges | Failles couvertes |
|-------------------------------|-------------------|
| Vérification d'identité et de propriété | FT-01, FT-02, FT-03, FT-04, FT-05, FT-13, FT-15, FB-08 |
| Machine à états du séquestre | FT-06, FT-07, FT-09, FT-11, FB-10 |
| Gestion de la caution | FT-08 |
| Chat sécurisé & anti-fuite | FT-16, FB-09 |
| Réputation & monbail Score | FT-23, FT-24, FB-04, FB-06 |
| Modèle économique & anti-contournement | FB-01, FB-02, FB-03, FB-05, FB-10, FB-12 |
| Comptes Gestionnaire / Agence | FT-13, FT-14, FB-11 |
| Mode diaspora | FT-10 |
| Accessibilité & résilience | FT-17, FT-18, FT-19, FT-21, FT-22 |
| Recours & arbitrage | FT-20, FT-03 |
| Réseau d'agents vérificateurs | FT-15 |
