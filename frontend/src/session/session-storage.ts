import type { User } from '../api/types.ts';

export type Session = {
  token: string;
  user: User;
  isDemo: boolean;
  // Milliseconds since 1970, like Date.now()
  expiresAt: number;
};

const KEY = 'alnitak.session';

const isSession = (value: unknown): value is Session => {
  const session = value as Session | null;
  return (
    typeof session?.token === 'string' &&
    typeof session.user?.name === 'string' &&
    typeof session.isDemo === 'boolean' &&
    typeof session.expiresAt === 'number'
  );
};

// The browser can block storage. The session then lasts until the page is reloaded.
export const loadSession = (): Session | null => {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return isSession(value) && value.expiresAt > Date.now() ? value : null;
  } catch {
    return null;
  }
};

export const saveSession = (session: Session | null) => {
  try {
    if (session) {
      sessionStorage.setItem(KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(KEY);
    }
  } catch {
    // Nothing to do: the session stays in memory.
  }
};
