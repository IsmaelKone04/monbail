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

const STORAGE_KEY = 'monbail.refreshToken';

function loadRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistRefreshToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(STORAGE_KEY, token);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* stockage indisponible (navigation privée) */
  }
}

interface TokenState {
  access: string | null;
  refresh: string | null;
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
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const tokens = useRef<TokenState>({ access: null, refresh: loadRefreshToken() });
  const refreshInFlight = useRef<Promise<boolean> | null>(null);

  const setTokens = useCallback((next: AuthTokens | null) => {
    tokens.current = {
      access: next?.accessToken ?? null,
      refresh: next?.refreshToken ?? null,
    };
    persistRefreshToken(next?.refreshToken ?? null);
  }, []);

  const doRefresh = useCallback(async (): Promise<boolean> => {
    if (refreshInFlight.current) return refreshInFlight.current;
    const current = tokens.current.refresh;
    if (!current) return false;

    refreshInFlight.current = (async () => {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: current }),
      });
      if (!res.ok) {
        setTokens(null);
        return false;
      }
      const bundle = (await res.json()) as AuthTokens;
      setTokens(bundle);
      return true;
    })();

    try {
      return await refreshInFlight.current;
    } finally {
      refreshInFlight.current = null;
    }
  }, [setTokens]);

  const authFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      const call = async (): Promise<Response> => {
        const headers = new Headers(init.headers);
        if (tokens.current.access) headers.set('authorization', `Bearer ${tokens.current.access}`);
        if (init.body && !headers.has('content-type')) {
          headers.set('content-type', 'application/json');
        }
        return fetch(`${API_URL}${path}`, { ...init, headers, cache: 'no-store' });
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

  // Hydratation initiale : si un refresh token est stocké, on ouvre la session.
  useEffect(() => {
    let active = true;
    (async () => {
      if (!tokens.current.refresh) {
        if (active) setStatus('anonymous');
        return;
      }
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

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw await readApiError(res);
      const session = (await res.json()) as AuthSession;
      setTokens(session.tokens);
      setUser(session.user);
      setStatus('authenticated');
      return session.user;
    },
    [setTokens],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw await readApiError(res);
      const session = (await res.json()) as AuthSession;
      setTokens(session.tokens);
      setUser(session.user);
      setStatus('authenticated');
      return session.user;
    },
    [setTokens],
  );

  const logout = useCallback(async () => {
    const current = tokens.current.refresh;
    if (current) {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(tokens.current.access
            ? { authorization: `Bearer ${tokens.current.access}` }
            : {}),
        },
        body: JSON.stringify({ refreshToken: current }),
      }).catch(() => undefined);
    }
    setTokens(null);
    setUser(null);
    setStatus('anonymous');
  }, [setTokens]);

  const value = useMemo<SessionContextValue>(
    () => ({ status, user, login, register, logout, refreshUser, authFetch }),
    [status, user, login, register, logout, refreshUser, authFetch],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession doit être utilisé dans <SessionProvider>');
  return ctx;
}

export { ApiError };
