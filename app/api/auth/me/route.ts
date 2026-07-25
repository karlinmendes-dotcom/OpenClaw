import { apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { getSessionUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

/**
 * Current session. Always 200 so the client can distinguish "signed out"
 * (`user: null`) from a transport failure, and "Firebase off" (`enabled:
 * false`) from "signed out".
 */
export async function GET() {
  if (!isAdminConfigured()) {
    return apiSuccess({ enabled: false, user: null });
  }

  const user = await getSessionUser();
  return apiSuccess({ enabled: true, user });
}
