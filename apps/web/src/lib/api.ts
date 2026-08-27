/** URL de l'API vue depuis le navigateur (exposée au bundle client). */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

/**
 * URL de l'API vue depuis le serveur Next (Server Components, route handlers).
 * En conteneur, le navigateur joint `localhost:3001` mais le serveur doit passer
 * par le nom de service Docker (`http://api:3001/api`).
 */
export const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? API_URL;

export async function apiGet<T>(path: string, opts?: { server?: boolean }): Promise<T> {
  const base = opts?.server ? API_INTERNAL_URL : API_URL;
  const res = await fetch(`${base}${path}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`API ${path} → ${res.status}`);
  }
  return res.json() as Promise<T>;
}
