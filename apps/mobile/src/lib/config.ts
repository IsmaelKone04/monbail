import Constants from 'expo-constants';

/**
 * URL de l'API REST.
 *
 * Ordre de résolution :
 *   1. `EXPO_PUBLIC_API_URL` — à poser dans `.env` pour cibler un serveur distant
 *      (staging, tunnel) ; c'est la voie recommandée hors développement local.
 *   2. `extra.apiUrl` d'`app.json` — valeur par défaut du dépôt.
 *   3. Dérivation depuis l'hôte du bundler Metro : sur un téléphone réel ou un
 *      émulateur Android, `localhost` pointe vers l'appareil, pas vers le poste de
 *      dev. On récupère donc l'IP LAN qu'Expo expose (`hostUri`) et on la combine
 *      avec le port de l'API (3001).
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv && fromEnv.length > 0) return stripTrailingSlash(fromEnv);

  const fromExtra = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl;
  const hostUri = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost;

  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:3001/api`;
    }
  }

  return stripTrailingSlash(fromExtra ?? 'http://localhost:3001/api');
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export const API_URL = resolveApiUrl();

/**
 * Origine du serveur temps réel (Socket.IO). La passerelle `/chat` est montée à
 * la racine HTTP, sans le préfixe `/api` : on le retire.
 */
export const WS_URL = API_URL.replace(/\/api$/, '');
