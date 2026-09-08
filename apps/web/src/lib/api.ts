import { API_INTERNAL_URL, API_URL } from './config';

export { API_URL, API_INTERNAL_URL };

export interface FieldError {
  champ: string;
  message: string;
}

/** Erreur d'API normalisée (statut HTTP + message français + détails par champ). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly erreurs: FieldError[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ApiErrorBody {
  message?: string | string[];
  erreurs?: FieldError[];
}

export async function readApiError(res: Response): Promise<ApiError> {
  let body: ApiErrorBody = {};
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    /* réponse sans corps JSON */
  }
  const message = Array.isArray(body.message)
    ? body.message.join(', ')
    : (body.message ?? `Erreur ${res.status}`);
  return new ApiError(res.status, message, body.erreurs ?? []);
}

/** Lecture non authentifiée (Server Components inclus via `server: true`). */
export async function apiGet<T>(path: string, opts?: { server?: boolean }): Promise<T> {
  const base = opts?.server ? API_INTERNAL_URL : API_URL;
  const res = await fetch(`${base}${path}`, { cache: 'no-store' });
  if (!res.ok) throw await readApiError(res);
  return res.json() as Promise<T>;
}

/** Écriture non authentifiée (endpoints publics : devis de séjour…). */
export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) throw await readApiError(res);
  return res.json() as Promise<T>;
}
