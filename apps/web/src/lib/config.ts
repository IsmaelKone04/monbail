/** URL de l'API vue depuis le navigateur (injectée dans le bundle au build). */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

/**
 * URL de l'API vue depuis le serveur Next (Server Components, route handlers).
 * En conteneur, le navigateur joint `localhost:3001` mais le serveur Next doit
 * passer par le nom de service Docker (`http://api:3001/api`).
 */
export const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? API_URL;

/**
 * Origine du serveur temps réel (Socket.IO). La passerelle est montée à la
 * racine HTTP, sans le préfixe `/api` : on le retire de `API_URL`.
 */
export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? API_URL.replace(/\/api\/?$/, '');
