# @monbail/mobile — application mobile (Expo)

Client mobile natif de monbail, pensé **mobile-first** pour le marché ivoirien
(l'essentiel du trafic se fait sur smartphone). Il couvre le cœur du parcours
locataire / acheteur : **recherche d'annonces avec assistant budget, séquestre,
messagerie temps réel, notifications**.

Les parcours plus lourds (dépôt des pièces KYC, création et modération
d'annonces, reçus, monétisation, place de marché de services) restent sur le
site web `@monbail/web` — l'app renvoie vers `monbail.ci` quand c'est nécessaire.

## Stack

| Élément | Choix | Pourquoi |
| --- | --- | --- |
| Runtime | **Expo SDK 54** (React Native 0.81, React 19.1, nouvelle architecture) | Build managé, mises à jour OTA possibles, pas de configuration native à maintenir pour le MVP. |
| Navigation | **expo-router 6** (routes typées, `app/`) | Même modèle mental que l'App Router de Next côté web. |
| Données serveur | **@tanstack/react-query 5** | Identique au web ; cache, `refetchInterval` pour le quasi-temps-réel des séquestres. |
| Temps réel | **socket.io-client** sur le namespace `/chat` | Réutilise la passerelle WebSocket de l'API ; jeton d'accès passé au handshake. |
| Session | access token en mémoire + refresh token dans **expo-secure-store** (Keychain / Keystore) | Pas de cookie `httpOnly` sur mobile ; l'API accepte déjà le refresh token dans le corps JSON, sans contrôle CSRF pour les clients sans cookie. |
| Domaine | **@monbail/domain** (workspace) | Enums, schémas Zod et fonctions pures partagés à l'octet près avec l'API et le web (validation des formulaires de connexion / inscription côté client). |
| Style | `StyleSheet` + jetons maison (`src/theme.ts`), police **Inter** (`@expo-google-fonts/inter`) | Charte « Silent Luxury » alignée à l'octet sur les jetons du web (`apps/web/src/app/globals.css`) : monochrome discret, micro-bordures ~7 %, éclats ≤ 5 % (vert sauge `#15803D`, champagne, terracotta, ambre Mobile Money). Un seul thème clair — évite une classe de bugs de contraste. Barre d'onglets translucide (`expo-blur`). |

## Arborescence

```
apps/mobile/
├── app/                        routes expo-router
│   ├── _layout.tsx             providers + chargement police Inter + Stack (en-têtes à la charte)
│   ├── (tabs)/                 barre d'onglets translucide (expo-blur)
│   │   ├── _layout.tsx         BlurView + réserve d'espace bas
│   │   ├── index.tsx           Rechercher (budget + commune + résultats)
│   │   ├── sequestres.tsx      Mes séquestres + réservations courte durée
│   │   ├── messages.tsx        Conversations
│   │   ├── notifications.tsx   Fil d'alertes
│   │   └── compte.tsx          Profil / déconnexion
│   ├── annonce/[id].tsx        Détail annonce + « Réserver » / « Contacter » / devis séjour
│   ├── sequestre/[id].tsx      Détail séquestre + financer / confirmer / litige
│   ├── reservation/[id].tsx    Détail réservation courte durée
│   ├── conversation/[id].tsx   Fil de messagerie temps réel
│   ├── connexion.tsx           (modale)
│   ├── inscription.tsx         (modale)
│   └── mot-de-passe-oublie.tsx (modale, OTP SMS)
├── src/
│   ├── theme.ts                jetons « Silent Luxury » + familles Inter
│   ├── components/             ui.tsx (primitives), listing-card.tsx, auth-gate.tsx
│   ├── hooks/queries.ts        hooks react-query
│   └── lib/                    config, api, session, query, chat-socket, labels, tab-bar
├── app.json                  config Expo
├── metro.config.js           résolution monorepo pnpm
└── eslint.config.js          eslint-config-expo (flat)
```

## Démarrer en local

Prérequis : l'API et la base tournent (`docker compose up --build` à la racine du
dépôt) et `pnpm install` a été lancé à la racine.

```bash
# depuis la racine du monorepo
pnpm --filter @monbail/mobile start
# ou : cd apps/mobile && npx expo start
```

Puis :

- **Téléphone** : installer *Expo Go*, scanner le QR code.
- **Émulateur Android** : touche `a` dans le terminal Expo.
- **Simulateur iOS** (macOS) : touche `i`.
- **Navigateur** (dépannage rapide) : `pnpm --filter @monbail/mobile web`.

### URL de l'API

Sur un téléphone réel ou un émulateur Android, `localhost` ne pointe pas vers
votre poste. Ordre de résolution (`src/lib/config.ts`) :

1. `EXPO_PUBLIC_API_URL` (fichier `.env`) — recommandé hors localhost ;
2. `extra.apiUrl` d'`app.json` ;
3. dérivation automatique depuis l'IP LAN exposée par Metro (`hostUri`) + port
   `3001`.

```bash
# apps/mobile/.env  (exemple)
EXPO_PUBLIC_API_URL=http://192.168.1.20:3001/api
```

## Contrôles

```bash
pnpm --filter @monbail/mobile typecheck   # tsc --noEmit
pnpm --filter @monbail/mobile lint        # eslint
npx expo-doctor                            # (dans apps/mobile) 18/18
npx expo export --platform android         # vérifie le bundle Metro
```

## Limites connues (MVP)

- Pas encore d'icône ni d'écran de démarrage personnalisés (`assets/`).
- Pas de notifications *push* natives (le fil in-app est rafraîchi par polling) —
  `expo-notifications` viendra plus tard.
- Pas de dépôt de pièces jointes dans le chat depuis mobile (lecture seule des
  pièces envoyées depuis le web).
- Écrans réservés aux propriétaires / agences / admin non repris : l'app cible
  d'abord le locataire / acheteur.
