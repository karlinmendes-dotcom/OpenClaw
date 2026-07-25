import 'server-only';

import { cookies } from 'next/headers';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth, getAdminDb } from './admin';
import { SESSION_COOKIE_NAME, getSessionDurationMs } from './config';
import { COLLECTIONS, type AriadnaClaims, type SessionUser, type UserRecord } from './types';
import { createLogger } from '@/lib/logger';

const log = createLogger('FirebaseSession');

function toSessionUser(token: DecodedIdToken): SessionUser {
  const claims = token as DecodedIdToken & Partial<AriadnaClaims>;
  return {
    uid: token.uid,
    email: token.email ?? null,
    displayName: (token.name as string | undefined) ?? null,
    photoURL: (token.picture as string | undefined) ?? null,
    role: claims.role ?? 'learner',
    clientId: claims.clientId ?? null,
    groupIds: Array.isArray(claims.groupIds) ? claims.groupIds : [],
  };
}

/**
 * Exchanges a client ID token for an httpOnly session cookie.
 *
 * The ID token is re-verified with `checkRevoked` so a signed-out or disabled
 * user cannot mint a long-lived cookie from a stale token.
 */
export async function createSessionCookie(idToken: string): Promise<{ maxAgeMs: number }> {
  const auth = getAdminAuth();
  if (!auth) throw new Error('Firebase Auth Admin is not configured');

  const decoded = await auth.verifyIdToken(idToken, true);
  const maxAgeMs = getSessionDurationMs();
  const sessionCookie = await auth.createSessionCookie(idToken, { expiresIn: maxAgeMs });

  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, sessionCookie, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(maxAgeMs / 1000),
    secure: process.env.NODE_ENV === 'production',
  });

  await touchLastLogin(decoded.uid);
  return { maxAgeMs };
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

/** Revokes every refresh token for the user, invalidating existing sessions. */
export async function revokeUserSessions(uid: string): Promise<void> {
  const auth = getAdminAuth();
  if (!auth) return;
  await auth.revokeRefreshTokens(uid);
}

/**
 * Verifies the session cookie of the incoming request.
 * Returns `null` for anonymous, expired or revoked sessions — never throws, so
 * callers can treat "not signed in" as an ordinary branch.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const auth = getAdminAuth();
  if (!auth) return null;

  const store = await cookies();
  const cookie = store.get(SESSION_COOKIE_NAME)?.value;
  if (!cookie) return null;

  try {
    const decoded = await auth.verifySessionCookie(cookie, true);
    return toSessionUser(decoded);
  } catch (error) {
    log.debug('Session cookie rejected:', error);
    return null;
  }
}

/** Same as `getSessionUser` but throws, for routes that require a session. */
export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new SessionRequiredError();
  return user;
}

export class SessionRequiredError extends Error {
  constructor() {
    super('Authentication required');
    this.name = 'SessionRequiredError';
  }
}

/**
 * Writes role/tenancy into the user's custom claims and mirrors them into the
 * `users` document. Claims are what Firestore rules read; the document is what
 * the admin UI lists.
 *
 * The caller must force a token refresh (or re-login) for new claims to reach
 * the client.
 */
export async function setUserClaims(uid: string, claims: AriadnaClaims): Promise<void> {
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) throw new Error('Firebase Admin is not configured');

  await auth.setCustomUserClaims(uid, {
    role: claims.role,
    ...(claims.clientId ? { clientId: claims.clientId } : {}),
    ...(claims.groupIds?.length ? { groupIds: claims.groupIds } : {}),
  });

  await db
    .collection(COLLECTIONS.users)
    .doc(uid)
    .set(
      {
        role: claims.role,
        clientId: claims.clientId ?? null,
        groupIds: claims.groupIds ?? [],
        updatedAt: Date.now(),
      },
      { merge: true },
    );
}

/**
 * Updates profile fields on an existing `users` document.
 * Does NOT provision new accounts — only admins create users.
 */
export async function touchProvisionedUserProfile(
  uid: string,
  profile: Partial<Pick<UserRecord, 'email' | 'displayName' | 'photoURL'>>,
): Promise<UserRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is not configured');

  const ref = db.collection(COLLECTIONS.users).doc(uid);
  const snapshot = await ref.get();
  if (!snapshot.exists) {
    const error = new Error('User is not provisioned');
    error.name = 'UserNotProvisionedError';
    throw error;
  }

  const existing = snapshot.data() as UserRecord;
  if (existing.status === 'disabled') {
    const error = new Error('User is disabled');
    error.name = 'UserDisabledError';
    throw error;
  }

  const now = Date.now();
  await ref.set(
    {
      ...(profile.email !== undefined ? { email: profile.email } : {}),
      ...(profile.displayName !== undefined ? { displayName: profile.displayName } : {}),
      ...(profile.photoURL !== undefined ? { photoURL: profile.photoURL } : {}),
      updatedAt: now,
      lastLoginAt: now,
    },
    { merge: true },
  );

  return {
    ...existing,
    email: profile.email !== undefined ? (profile.email ?? null) : existing.email,
    displayName:
      profile.displayName !== undefined ? (profile.displayName ?? null) : existing.displayName,
    photoURL: profile.photoURL !== undefined ? (profile.photoURL ?? null) : existing.photoURL,
    updatedAt: now,
    lastLoginAt: now,
  };
}

/** @deprecated Use touchProvisionedUserProfile — self-signup provisioning is closed. */
export async function ensureUserRecord(
  uid: string,
  profile: Partial<Pick<UserRecord, 'email' | 'displayName' | 'photoURL'>>,
): Promise<void> {
  await touchProvisionedUserProfile(uid, profile);
}

async function touchLastLogin(uid: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  try {
    const ref = db.collection(COLLECTIONS.users).doc(uid);
    const snapshot = await ref.get();
    if (!snapshot.exists) return;
    await ref.set({ lastLoginAt: Date.now() }, { merge: true });
  } catch (error) {
    log.debug('Could not record lastLoginAt:', error);
  }
}
