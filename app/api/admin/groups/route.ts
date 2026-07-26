import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { createGroup, listGroups } from '@/lib/firebase/tenancy';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiGroups');
export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    // Managers need read access for team dashboard filters.
    const user = await requireApiUser('manager');
    const clientId = new URL(request.url).searchParams.get('clientId');
    if (!clientId) return apiError('MISSING_REQUIRED_FIELD', 400, 'clientId is required');
    const groups = await listGroups(user, clientId);
    return apiSuccess({ groups });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to list groups');
    }
  }
}

export async function POST(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const body = (await request.json()) as {
      clientId?: string;
      name?: string;
      description?: string;
    };
    if (!body.clientId || !body.name?.trim()) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'clientId and name are required');
    }
    const group = await createGroup(user, {
      clientId: body.clientId,
      name: body.name,
      description: body.description,
    });
    return apiSuccess({ group }, 201);
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to create group');
    }
  }
}
