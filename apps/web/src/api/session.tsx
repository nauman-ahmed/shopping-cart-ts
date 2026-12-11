import { useQueryClient } from '@tanstack/react-query';
import { createContext, ReactNode, useContext, useMemo, useState } from 'react';
import { ApiClient, createClient } from './client';

/** The demo users from the seed data. "Logging in" means choosing one; the API reads it from X-User-Id. */
export const USERS = [
  { id: 25, name: 'Anna' },
  { id: 26, name: 'Ben' },
] as const;

interface Session {
  userId: number;
  switchUser: (id: number) => void;
  api: ApiClient;
}

const SessionContext = createContext<Session | null>(null);

function storedUser(): number {
  try {
    const id = Number(localStorage.getItem('userId'));
    return USERS.some((u) => u.id === id) ? id : USERS[0].id;
  } catch {
    return USERS[0].id;
  }
}

export function SessionProvider({ children, api }: { children: ReactNode; api?: ApiClient }) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState(storedUser);

  const value = useMemo<Session>(() => {
    const client = api ?? createClient(() => userId);
    return {
      userId,
      api: client,
      switchUser: (id) => {
        try {
          localStorage.setItem('userId', String(id));
        } catch {
          // private mode: the choice just isn't remembered
        }
        setUserId(id);
        queryClient.clear(); // carts and orders belong to the previous user
      },
    };
  }, [api, userId, queryClient]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider');
  return session;
}
