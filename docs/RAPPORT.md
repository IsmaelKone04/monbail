# monbail — Rapport d'avancement

Journal daté des décisions structurantes et des jalons. Chaque entrée dit **ce qui a
changé** et **pourquoi**, sans dupliquer `git log`.

---

## 2026-08-27 — Cadrage métier et analyse de risques

**Contexte** : avant tout développement, validation de la logique métier et de
l'architecture fonctionnelle.

**Produit** :

- [docs/ANALYSE-RISQUES.md](./ANALYSE-RISQUES.md) — registre exhaustif :
  - 24 failles terrain (`FT-01` à `FT-24`) : fraudes identité/propriété (faux
    bailleur, faux titres, indivision, photos volées), fraudes transaction (arnaque à
    l'avance, double location, caution non restituée, chargeback MM), fraudes des
    intermédiaires (démarcheur informel, agence fantôme, corruption des vérificateurs),
    réalités numériques (fuite WhatsApp, méfiance du paiement en ligne, alphabétisation
    numérique, connectivité/délestage, faible recours juridique, adressage flou).
  - 12 failles business (`FB-01` à `FB-12`) centrées sur la **désintermédiation**.
  - Une contre-mesure traçable par faille + tableau de traçabilité vers le cahier des
    charges. Toutes adossées à un **Fonds de garantie monbail**.
- [docs/CAHIER-DES-CHARGES.md](./CAHIER-DES-CHARGES.md) v0.1 — logique métier complète,
  trois types de comptes détaillés, machines à états (annonce, séquestre), gestion de
  la caution, chat anti-fuite, 17 fonctionnalités premium, architecture multiplateforme.
- [README.md](../README.md) — créé, avec sections dédiées « Sécurité & lutte contre la
  fraude » et « Modèle économique & anti-contournement ».

**Arbitrages proposés (à valider par Ismaël)** :

1. **Backend = NestJS** (vs Fastify / FastAPI) : WebSocket natif + Redis adapter pour
   le chat, structure adaptée à une machine à états financière auditable, langage
   unique avec le front.
2. **Passage à un monorepo** pnpm/Turborepo (`apps/` + `packages/`) au lieu de la
   structure `/backend` `/frontend` `/docker` initiale.
3. **Ajout d'un client mobile natif React Native (Expo)** au périmètre (demande
   multiplateforme : Web responsive + Mobile natif).
4. **Modèle économique anti-contournement** : frais de déblocage précoce + commission
   séquestre à la source + gestion locative récurrente + monbail Score portable,
   plutôt qu'une commission unique à la mise en relation (structurellement
   contournable).
5. **Caution systématiquement séquestrée par monbail** pendant toute la durée du bail.
6. **Réseau d'agents vérificateurs salariés** (affectation aléatoire, double contrôle),
   avec le coût opérationnel que cela implique.

**Prochaine étape** : validation des arbitrages ci-dessus, puis scaffolding (jalon
M0) — `git init`, structure monorepo, infra Docker (PostgreSQL + Redis + MinIO + API +
Web), schéma Prisma initial, `.env.example`, healthchecks.

**Décision stack backend** : NestJS retenu (proposé, en attente de confirmation
explicite d'Ismaël avant `git init`).
