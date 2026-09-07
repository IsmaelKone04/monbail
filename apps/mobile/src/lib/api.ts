import { API_URL } from './config';

export { API_URL };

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

/** Lecture non authentifiée (endpoints publics : annonces, baromètre, aide…). */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { headers: { accept: 'application/json' } });
  if (!res.ok) throw await readApiError(res);
  return (await res.json()) as T;
}
