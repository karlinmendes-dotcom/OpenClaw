import 'server-only';

import { NextResponse } from 'next/server';
import { apiError } from '@/lib/server/api-response';
import { getSessionUser, SessionRequiredError } from '@/lib/firebase/session';
import { hasAtLeastRole } from '@/lib/firebase/roles';
import type { SessionUser, UserRole } from '@/lib/firebase/types';

export async function requireApiUser(minimum?: UserRole): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new SessionRequiredError();
  if (minimum && !hasAtLeastRole(user, minimum)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  return user;
}

export function handleApiAuthError(error: unknown): NextResponse {
  if (error instanceof SessionRequiredError || (error as Error)?.name === 'SessionRequiredError') {
    return apiError('UNAUTHENTICATED', 401, 'Authentication required');
  }
  if ((error as Error)?.name === 'ForbiddenError') {
    return apiError('FORBIDDEN', 403, 'Insufficient permissions');
  }
  throw error;
}

// Re-export client-safe helpers so server routes can import from one place.
export { canAccessAdmin, canConfigureAi } from '@/lib/firebase/roles';
