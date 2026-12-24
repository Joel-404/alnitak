import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createApiClient, type ApiClient } from '../api/client.ts';
import type { AuthResult } from '../api/types.ts';
import { loadSession, saveSession, type Session } from './session-storage.ts';

const API_URL = import.meta.env.VITE_API_URL ?? '/api';

type SessionContextValue = {
  // null when nobody is signed in
  session: Session | null;
  // Already sends the token of the current session
  api: ApiClient;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  enterDemo: () => Promise<void>;
  logout: () => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState(loadSession);

  const updateSession = useCallback((next: Session | null) => {
    saveSession(next);
    setSession(next);
  }, []);

  // The token lasts one hour. Leaving at that moment is clearer than failing on the next click.
  useEffect(() => {
    if (!session) {
      return;
    }
    const timer = setTimeout(() => updateSession(null), session.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [session, updateSession]);

  const value = useMemo<SessionContextValue>(() => {
    const logout = () => updateSession(null);
    const api = createApiClient({
      baseUrl: API_URL,
      token: session?.token,
      onUnauthorized: logout,
    });
    const publicApi = createApiClient({ baseUrl: API_URL });

    const start = ({ token, user, expiresIn }: AuthResult, isDemo: boolean) =>
      updateSession({ token, user, isDemo, expiresAt: Date.now() + expiresIn * 1000 });

    return {
      session,
      api,
      login: async (credentials) =>
        start(await publicApi.post<AuthResult>('/auth/login', credentials), false),
      enterDemo: async () => start(await publicApi.post<AuthResult>('/auth/demo'), true),
      logout,
    };
  }, [session, updateSession]);

  return <SessionContext value={value}>{children}</SessionContext>;
};

export const useSession = (): SessionContextValue => {
  const value = useContext(SessionContext);

  if (!value) {
    throw new Error('useSession must be used inside <SessionProvider>');
  }

  return value;
};
