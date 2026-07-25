import { apiError, apiSuccess } from '@/lib/server/api-response';
import { getAdminAuth, isAdminConfigured } from '@/lib/firebase/admin';
import {
  clearSessionCookie,
  createSessionCookie,
  getSessionUser,
  touchProvisionedUserProfile,
} from '@/lib/firebase/session';
import { createLogger } from '@/lib/logger';

const log = createLogger('AuthSession');

export const runtime = 'nodejs';

interface SessionBody {
  idToken?: string;
  profile?: {
    email?: string | null;
    displayName?: string | null;
    photoURL?: string | null;
  };
}

/**
 * Exchange a Firebase ID token for an httpOnly session cookie.
 * Only users previously provisioned by an admin (Firestore `users/{uid}`) may
 * establish a session — public self-signup is closed.
 */
export async function POST(request: Request) {
  if (!isAdminConfigured()) {
    return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured on this server');
  }

  let body: SessionBody;
  try {
    body = (await request.json()) as SessionBody;
  } catch {
    return apiError('INVALID_REQUEST', 400, 'Invalid JSON body');
  }

  if (!body.idToken) {
    return apiError('MISSING_REQUIRED_FIELD', 400, 'idToken is required');
  }

  try {
    const auth = getAdminAuth();
    if (!auth) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Auth Admin is not configured');
    }

    // Verify first so we know the uid before minting a cookie.
    const decoded = await auth.verifyIdToken(body.idToken, true);

    try {
      await touchProvisionedUserProfile(decoded.uid, {
        email: body.profile?.email ?? decoded.email ?? null,
        displayName: body.profile?.displayName ?? (decoded.name as string | undefined) ?? null,
        photoURL: body.profile?.photoURL ?? (decoded.picture as string | undefined) ?? null,
      });
    } catch (provisionError) {
      const name = (provisionError as Error)?.name;
      if (name === 'UserNotProvisionedError') {
        return apiError(
          'FORBIDDEN',
          403,
          'Tu cuenta no está habilitada. Pide a un administrador que te invite.',
        );
      }
      if (name === 'UserDisabledError') {
        return apiError('FORBIDDEN', 403, 'Tu cuenta está deshabilitada.');
      }
      throw provisionError;
    }

    await createSessionCookie(body.idToken);
    const user = await getSessionUser();
    if (!user) {
      return apiError('INVALID_CREDENTIALS', 401, 'Could not establish a session');
    }

    return apiSuccess({ user });
  } catch (error) {
    log.warn('Session creation failed:', error);
    await clearSessionCookie().catch(() => undefined);
    return apiError('INVALID_CREDENTIALS', 401, 'Invalid or expired ID token');
  }
}

/** Sign out — drops the session cookie. */
export async function DELETE() {
  await clearSessionCookie();
  return apiSuccess({ signedOut: true });
}
