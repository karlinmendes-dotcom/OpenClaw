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
    const body = (await request.json()) as {
      name?: string;
      slug?: string;
      knowledgeSource?: {
        type?: 'none' | 'http' | 'gcs';
        endpoint?: string;
        prefix?: string;
        label?: string;
      };
      id?: string;
    };

    // Update existing client (knowledge source / name).
    if (body.id) {
      const user = await requireApiUser('client_admin');
      const { updateClient } = await import('@/lib/firebase/tenancy');
      const client = await updateClient(user, body.id, {
        name: body.name,
        knowledgeSource: body.knowledgeSource
          ? {
              type: body.knowledgeSource.type || 'none',
              endpoint: body.knowledgeSource.endpoint,
              prefix: body.knowledgeSource.prefix,
              label: body.knowledgeSource.label,
            }
          : undefined,
      });
      return apiSuccess({ client });
    }

    const user = await requireApiUser('platform_admin');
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
