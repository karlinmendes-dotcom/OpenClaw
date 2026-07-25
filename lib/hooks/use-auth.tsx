'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  getFirebaseAuth,
  initFirebaseAnalytics,
  isFirebaseConfigured,
} from '@/lib/firebase/client';
import type { SessionUser } from '@/lib/firebase/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('Auth');

interface AuthContextValue {
  /** False when Firebase is not configured — the app runs in local-only mode. */
  enabled: boolean;
  /** True until the initial session lookup settles. */
  loading: boolean;
  /** Server-verified session, including role and tenant. */
  user: SessionUser | null;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  /** Existing Google accounts only — new Google identities are rejected server-side. */
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-reads the session, e.g. after an admin changed the user's role. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchSession(): Promise<{ enabled: boolean; user: SessionUser | null }> {
  const response = await fetch('/api/auth/me', { cache: 'no-store' });
  if (!response.ok) return { enabled: false, user: null };
  const data = (await response.json()) as {
    enabled?: boolean;
    user?: SessionUser | null;
  };
  return { enabled: data.enabled ?? false, user: data.user ?? null };
}

/**
 * Trades the Firebase ID token for the httpOnly session cookie the server
 * verifies. The client SDK's own persistence is not enough: server components
 * and route handlers only see cookies.
 */
async function exchangeIdToken(firebaseUser: User): Promise<SessionUser | null> {
  const idToken = await firebaseUser.getIdToken();
  const response = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken,
      profile: {
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        photoURL: firebaseUser.photoURL,
      },
    }),
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    // Drop the client Auth session so a rejected Google identity does not linger.
    try {
      await firebaseSignOut(getFirebaseAuth());
    } catch {
      /* ignore */
    }
    const message =
      (typeof detail?.error === 'string' && detail.error) ||
      (response.status >= 500
        ? 'Error del servidor al crear la sesión. Intenta de nuevo en unos minutos.'
        : 'Could not establish a session');
    throw new Error(message);
  }

  const data = (await response.json()) as { user?: SessionUser };
  return data.user ?? null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const enabled = isFirebaseConfigured();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(enabled);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const session = await fetchSession();
      setUser(session.user);
    } catch (error) {
      log.warn('Could not read session:', error);
      setUser(null);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    void initFirebaseAnalytics();

    let cancelled = false;
    void refresh().finally(() => {
      if (!cancelled) setLoading(false);
    });

    // Keeps the cookie in sync when the SDK silently refreshes the ID token
    // (hourly) or when the user signs out from another tab.
    const unsubscribe = onIdTokenChanged(getFirebaseAuth(), async (firebaseUser) => {
      if (cancelled) return;
      if (!firebaseUser) {
        setUser(null);
        return;
      }
      try {
        const session = await exchangeIdToken(firebaseUser);
        if (!cancelled) setUser(session);
      } catch (error) {
        log.warn('Token refresh could not be persisted:', error);
        if (!cancelled) setUser(null);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [enabled, refresh]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const credential = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
    setUser(await exchangeIdToken(credential.user));
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const credential = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
    setUser(await exchangeIdToken(credential.user));
  }, []);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(getFirebaseAuth());
    } finally {
      await fetch('/api/auth/session', { method: 'DELETE' });
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      enabled,
      loading,
      user,
      signInWithEmail,
      signInWithGoogle,
      signOut,
      refresh,
    }),
    [enabled, loading, user, signInWithEmail, signInWithGoogle, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
