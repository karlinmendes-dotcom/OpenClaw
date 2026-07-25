import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import {
  clearSessionCookie,
  createSessionCookie,
  ensureUserRecord,
  getSessionUser,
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

/** Exchange a Firebase ID token for an httpOnly session cookie. */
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
    await createSessionCookie(body.idToken);
    const user = await getSessionUser();
    if (!user) {
      return apiError('INVALID_CREDENTIALS', 401, 'Could not establish a session');
    }

    await ensureUserRecord(user.uid, {
      email: body.profile?.email ?? user.email,
      displayName: body.profile?.displayName ?? user.displayName,
      photoURL: body.profile?.photoURL ?? user.photoURL,
    });

    return apiSuccess({ user });
  } catch (error) {
    log.warn('Session creation failed:', error);
    return apiError('INVALID_CREDENTIALS', 401, 'Invalid or expired ID token');
  }
}

/** Sign out — drops the session cookie. */
export async function DELETE() {
  await clearSessionCookie();
  return apiSuccess({ signedOut: true });
}
