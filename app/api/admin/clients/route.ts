import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { createClient, listClients } from '@/lib/firebase/tenancy';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiClients');
export const runtime = 'nodejs';

export async function GET() {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const clients = await listClients(user);
    return apiSuccess({ clients });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to list clients');
    }
  }
}

export async function POST(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('platform_admin');
    const body = (await request.json()) as { name?: string; slug?: string };
    if (!body.name?.trim()) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'name is required');
    }
    const client = await createClient(user, { name: body.name, slug: body.slug });
    return apiSuccess({ client }, 201);
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to create client');
    }
  }
}
