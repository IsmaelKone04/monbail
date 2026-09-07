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
import * as SecureStore from 'expo-secure-store';
import type { AuthSession, AuthTokens, AuthUser, LoginInput, RegisterInput } from '@monbail/domain';
import { API_URL, ApiError, readApiError } from './api';

/**
 * Session mobile.
 *
 * Le client web garde son jeton de rafraîchissement dans un cookie `httpOnly` ;
 * sur mobile il n'y a pas de cookie de navigateur, donc on le range dans le
 * trousseau chiffré de l'OS (`expo-secure-store` → Keychain iOS / Keystore
 * Android). L'API accepte ce jeton dans le corps JSON (`/auth/refresh`,
 * `/auth/logout`) et n'impose pas de contrôle anti-CSRF aux clients sans cookie.
 *
 * En mémoire vive on ne garde que l'access token, court et jamais persisté. À
 * chaque rafraîchissement l'API fait tourner le refresh token (rotation +
 * détection de réutilisation) : on réécrit donc systématiquement la nouvelle
 * valeur dans le trousseau.
 */

const REFRESH_KEY = 'monbail.refreshToken';

async function readRefreshToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(REFRESH_KEY);
  } catch {
    return null;
  }
}

async function writeRefreshToken(token: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(REFRESH_KEY, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED,
    });
  } catch {
    /* trousseau indisponible : la session ne survivra pas au redémarrage */
  }
}

async function clearRefreshToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  } catch {
    /* rien à faire */
  }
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
      const stored = await readRefreshToken();
      if (!stored) {
        accessToken.current = null;
        return false;
      }
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: stored }),
      }).catch(() => null);

      if (!res || !res.ok) {
        accessToken.current = null;
        if (res && (res.status === 401 || res.status === 403)) {
          await clearRefreshToken();
        }
        return false;
      }
      const bundle = (await res.json()) as AuthTokens;
      accessToken.current = bundle.accessToken;
      await writeRefreshToken(bundle.refreshToken);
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
        headers.set('accept', 'application/json');
        if (accessToken.current) headers.set('authorization', `Bearer ${accessToken.current}`);
        if (init.body && !headers.has('content-type')) {
          headers.set('content-type', 'application/json');
        }
        return fetch(`${API_URL}${path}`, { ...init, headers });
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

  // Hydratation initiale : on tente un rafraîchissement à partir du trousseau.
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

  const openSession = useCallback(async (session: AuthSession) => {
    accessToken.current = session.tokens.accessToken;
    await writeRefreshToken(session.tokens.refreshToken);
    setUser(session.user);
    setStatus('authenticated');
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw await readApiError(res);
      const session = (await res.json()) as AuthSession;
      await openSession(session);
      return session.user;
    },
    [openSession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw await readApiError(res);
      const session = (await res.json()) as AuthSession;
      await openSession(session);
      return session.user;
    },
    [openSession],
  );

  const logout = useCallback(async () => {
    const stored = await readRefreshToken();
    if (stored) {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: stored }),
      }).catch(() => undefined);
    }
    await clearRefreshToken();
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
