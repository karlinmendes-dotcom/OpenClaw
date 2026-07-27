import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { isPlatformAdmin } from '@/lib/firebase/roles';
import { setUserClaims } from '@/lib/firebase/session';
import { createUserAccount, listAllUsers, listUsersForClient } from '@/lib/firebase/tenancy';
import type { UserRole } from '@/lib/firebase/types';
import { USER_ROLES } from '@/lib/firebase/types';
import { createLogger } from '@/lib/logger';
import { resolveAppUrl, sendUserWelcomeEmail } from '@/lib/server/email';

const log = createLogger('ApiUsers');
export const runtime = 'nodejs';

function appUrlFromRequest(request: Request): string {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || 'https';
  if (!host) return resolveAppUrl();
  // Ephemeral Vercel preview hosts should not appear in invite emails.
  const isEphemeralPreview =
    /\.vercel\.app$/i.test(host) && !/^ariadna-lake\.vercel\.app$/i.test(host);
  if (isEphemeralPreview) return resolveAppUrl();
  return resolveAppUrl(`${proto}://${host}`);
}

export async function GET(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const clientId = new URL(request.url).searchParams.get('clientId');

    if (isPlatformAdmin(user) && !clientId) {
      return apiSuccess({ users: await listAllUsers(user) });
    }
    if (!clientId) return apiError('MISSING_REQUIRED_FIELD', 400, 'clientId is required');
    return apiSuccess({ users: await listUsersForClient(user, clientId) });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to list users');
    }
  }
}

export async function POST(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const actor = await requireApiUser('client_admin');
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      displayName?: string;
      role?: UserRole;
      clientId?: string | null;
      groupIds?: string[];
    };

    if (!body.email?.trim() || !body.password) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'email and password are required');
    }
    if (body.role && !USER_ROLES.includes(body.role)) {
      return apiError('INVALID_REQUEST', 400, 'Invalid role');
    }

    const user = await createUserAccount(actor, {
      email: body.email,
      password: body.password,
      displayName: body.displayName,
      role: body.role,
      clientId: body.clientId,
      groupIds: body.groupIds,
    });

    // Best-effort welcome email — account creation must not fail if mail is down.
    try {
      await sendUserWelcomeEmail({
        email: user.email ?? body.email,
        displayName: user.displayName,
        password: body.password,
        role: user.role,
        appUrl: appUrlFromRequest(request),
      });
    } catch (mailError) {
      log.error('Welcome email failed (user was still created)', mailError);
    }

    return apiSuccess({ user }, 201);
  } catch (error) {
    if ((error as Error)?.name === 'ValidationError') {
      return apiError('INVALID_REQUEST', 400, (error as Error).message);
    }
    const code = (error as { code?: string })?.code;
    if (code === 'auth/email-already-exists') {
      return apiError('INVALID_REQUEST', 409, 'Ese correo ya tiene una cuenta');
    }
    if (code === 'auth/invalid-email') {
      return apiError('INVALID_REQUEST', 400, 'Correo inválido');
    }
    if (code === 'auth/invalid-password' || code === 'auth/weak-password') {
      return apiError('INVALID_REQUEST', 400, 'La contraseña debe tener al menos 6 caracteres');
    }
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to create user');
    }
  }
}

export async function PATCH(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const actor = await requireApiUser('client_admin');
    const body = (await request.json()) as {
      uid?: string;
      role?: UserRole;
      clientId?: string | null;
      groupIds?: string[];
    };

    if (!body.uid) return apiError('MISSING_REQUIRED_FIELD', 400, 'uid is required');
    if (body.role && !USER_ROLES.includes(body.role)) {
      return apiError('INVALID_REQUEST', 400, 'Invalid role');
    }

    // Only platform admins can grant platform_admin or leave a user without a client.
    if (body.role === 'platform_admin' && !isPlatformAdmin(actor)) {
      return apiError('FORBIDDEN', 403, 'Only platform admins can grant that role');
    }
    if (!isPlatformAdmin(actor)) {
      if (body.clientId && body.clientId !== actor.clientId) {
        return apiError('FORBIDDEN', 403, 'Cannot assign users to another client');
      }
    }

    const role = body.role ?? 'learner';
    const clientId =
      role === 'platform_admin' ? undefined : (body.clientId ?? actor.clientId ?? undefined);
    const groupIds = body.groupIds ?? [];

    await setUserClaims(body.uid, {
      role,
      ...(clientId ? { clientId } : {}),
      ...(groupIds.length ? { groupIds } : {}),
    });

    return apiSuccess({ updated: true });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to update user');
    }
  }
}
