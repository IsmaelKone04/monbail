'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AuthSession, AuthTokens, AuthUser, LoginInput, RegisterInput } from '@monbail/domain';
import { API_URL, ApiError, readApiError } from './api';

const CSRF_COOKIE = 'mb_csrf';
const CSRF_HEADER = 'x-csrf-token';

/**
 * Le jeton de rafraîchissement vit désormais dans un cookie `httpOnly` posé par
 * l'API (`mb_rt`) : invisible au JavaScript, donc hors de portée d'une injection
 * XSS. Le navigateur le renvoie tout seul sur `/auth/refresh` et `/auth/logout`.
 * Ne reste en mémoire que l'access token, court et jamais persisté.
 */

function readCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  for (const part of document.cookie.split('; ')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq) === CSRF_COOKIE) {
      return decodeURIComponent(part.slice(eq + 1));
    }
  }
  return null;
}

/** Garantit la présence du cookie `mb_csrf` (le récupère si besoin). */
async function ensureCsrf(): Promise<void> {
  if (readCsrfToken()) return;
  await fetch(`${API_URL}/auth/csrf`, { credentials: 'include' }).catch(() => undefined);
}

function csrfHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const token = readCsrfToken();
  if (token) headers.set(CSRF_HEADER, token);
  return headers;
}

type SessionStatus = 'loading' | 'authenticated' | 'anonymous';

interface SessionContextValue {
  status: SessionStatus;
  user: AuthUser | null;
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /** Fetch authentifié : injecte l'access token, rafraîchit une fois sur 401. */
  authFetch: <T>(path: string, init?: RequestInit) => Promise<T>;
  /** Access token courant (pour le handshake WebSocket) ; rafraîchit si absent. */
  getAccessToken: () => Promise<string | null>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const accessToken = useRef<string | null>(null);
  const refreshInFlight = useRef<Promise<boolean> | null>(null);

  const doRefresh = useCallback(async (): Promise<boolean> => {
    if (refreshInFlight.current) return refreshInFlight.current;

    refreshInFlight.current = (async () => {
      await ensureCsrf();
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: csrfHeaders({ 'content-type': 'application/json' }),
        body: '{}',
      });
      if (!res.ok) {
        accessToken.current = null;
        return false;
      }
      const bundle = (await res.json()) as AuthTokens;
      accessToken.current = bundle.accessToken;
      return true;
    })();

    try {
      return await refreshInFlight.current;
    } finally {
      refreshInFlight.current = null;
    }
  }, []);

  const authFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      const call = async (): Promise<Response> => {
        const headers = new Headers(init.headers);
        if (accessToken.current) headers.set('authorization', `Bearer ${accessToken.current}`);
        if (init.body && !headers.has('content-type')) {
          headers.set('content-type', 'application/json');
        }
        return fetch(`${API_URL}${path}`, {
          ...init,
          headers,
          credentials: 'include',
          cache: 'no-store',
        });
      };

      let res = await call();
      if (res.status === 401 && (await doRefresh())) {
        res = await call();
      }
      if (res.status === 204) return undefined as T;
      if (!res.ok) throw await readApiError(res);
      return (await res.json()) as T;
    },
    [doRefresh],
  );

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (accessToken.current) return accessToken.current;
    await doRefresh();
    return accessToken.current;
  }, [doRefresh]);

  const refreshUser = useCallback(async () => {
    try {
      const me = await authFetch<AuthUser>('/auth/me');
      setUser(me);
      setStatus('authenticated');
    } catch {
      setUser(null);
      setStatus('anonymous');
    }
  }, [authFetch]);

  // Hydratation initiale : on tente un rafraîchissement ; s'il n'y a pas de
  // cookie de session valide, l'API répond 401 et on bascule anonyme.
  useEffect(() => {
    let active = true;
    (async () => {
      const ok = await doRefresh();
      if (!active) return;
      if (!ok) {
        setStatus('anonymous');
        return;
      }
      await refreshUser();
    })();
    return () => {
      active = false;
    };
  }, [doRefresh, refreshUser]);

  const openSession = useCallback((session: AuthSession) => {
    accessToken.current = session.tokens.accessToken;
    setUser(session.user);
    setStatus('authenticated');
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw await readApiError(res);
      const session = (await res.json()) as AuthSession;
      openSession(session);
      return session.user;
    },
    [openSession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw await readApiError(res);
      const session = (await res.json()) as AuthSession;
      openSession(session);
      return session.user;
    },
    [openSession],
  );

  const logout = useCallback(async () => {
    await ensureCsrf();
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: csrfHeaders({
        'content-type': 'application/json',
        ...(accessToken.current ? { authorization: `Bearer ${accessToken.current}` } : {}),
      }),
      body: '{}',
    }).catch(() => undefined);
    accessToken.current = null;
    setUser(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({ status, user, login, register, logout, refreshUser, authFetch, getAccessToken }),
    [status, user, login, register, logout, refreshUser, authFetch, getAccessToken],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession doit être utilisé dans <SessionProvider>');
  return ctx;
}

export { ApiError };
