import { useQueryClient } from '@tanstack/react-query';
import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { ApiClient, createClient } from './client';
import type { User } from './types';

interface StoredSession {
  token: string;
  user: User;
  expiresAt: number; // ms since epoch
}

interface Session {
  user: User | null;
  api: ApiClient;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const SessionContext = createContext<Session | null>(null);
const KEY = 'shop.session';

/**
 * The access token lives in sessionStorage: it survives a page reload but not closing the tab.
 * (An httpOnly cookie would also hide it from JavaScript; see the README.)
 */
function load(): StoredSession | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as StoredSession | null;
    return stored && stored.expiresAt > Date.now() ? stored : null;
  } catch {
    return null;
  }
}

function save(session: StoredSession | null): void {
  try {
    if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage unavailable: the session just won't survive a reload
  }
}

export function SessionProvider({ children, api: injected }: { children: ReactNode; api?: ApiClient }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<StoredSession | null>(load);

  const logout = useCallback(() => {
    save(null);
    setSession(null);
    queryClient.clear(); // carts and orders belong to the previous user
  }, [queryClient]);

  // the client reads the token through a ref, so one client instance always sends the current token
  const tokenRef = useRef<string | null>(session?.token ?? null);
  tokenRef.current = session?.token ?? null;

  const api = useMemo(
    () => injected ?? createClient({ token: () => tokenRef.current, onUnauthorized: logout }),
    [injected, tokenRef, logout],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await api.login(email, password);
      const next = { token: result.accessToken, user: result.user, expiresAt: Date.now() + result.expiresIn * 1000 };
      tokenRef.current = next.token;
      save(next);
      queryClient.clear();
      setSession(next);
    },
    [api, tokenRef, queryClient],
  );

  const value = useMemo<Session>(() => ({ user: session?.user ?? null, api, login, logout }), [session, api, login, logout]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider');
  return session;
}
