import { useQueryClient } from '@tanstack/react-query';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiClient, createClient } from './client';
import type { LoginResult, User } from './types';

interface Session {
  user: User | null;
  /** True while the app checks on startup whether the refresh cookie still holds a session. */
  checking: boolean;
  api: ApiClient;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

/**
 * The access token is kept in memory only, never in localStorage or sessionStorage, so injected
 * scripts cannot find it in storage. The long-lived refresh token is in an httpOnly cookie that
 * JavaScript cannot read at all. After a reload the app calls /auth/refresh to get a new access
 * token, and it does the same whenever the API rejects an expired one.
 */
export function SessionProvider({ children, api: injected }: { children: ReactNode; api?: ApiClient }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const tokenRef = useRef<string | null>(null);
  const renewing = useRef<Promise<string | null> | null>(null);
  const apiRef = useRef<ApiClient | null>(null);

  const signedOut = useCallback(() => {
    tokenRef.current = null;
    setUser(null);
    queryClient.clear(); // carts and orders belong to the previous user
  }, [queryClient]);

  const signedIn = useCallback((result: LoginResult) => {
    tokenRef.current = result.accessToken;
    setUser(result.user);
  }, []);

  /**
   * One refresh at a time: the server rotates the refresh token, and sending the same one twice
   * looks like a stolen token and ends the session. Parallel callers share the request in flight.
   */
  const renewToken = useCallback(() => {
    renewing.current ??= (apiRef.current as ApiClient)
      .refresh()
      .then((result) => {
        signedIn(result);
        return result.accessToken;
      })
      .catch(() => {
        signedOut();
        return null;
      })
      .finally(() => {
        renewing.current = null;
      });
    return renewing.current;
  }, [signedIn, signedOut]);

  const api = useMemo(() => injected ?? createClient({ token: () => tokenRef.current, renewToken }), [injected, renewToken]);
  apiRef.current = api;

  useEffect(() => {
    void renewToken().finally(() => setChecking(false));
  }, [renewToken]);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await api.login(email, password);
      queryClient.clear();
      signedIn(result);
    },
    [api, queryClient, signedIn],
  );

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined); // logged out locally even if the server is unreachable
    signedOut();
  }, [api, signedOut]);

  const value = useMemo<Session>(() => ({ user, checking, api, login, logout }), [user, checking, api, login, logout]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider');
  return session;
}
