import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import {
  createAssignment,
  deleteAssignment,
  listAssignments,
} from '@/lib/firebase/tenancy';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiAssignments');
export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const clientId = new URL(request.url).searchParams.get('clientId');
    if (!clientId) return apiError('MISSING_REQUIRED_FIELD', 400, 'clientId is required');
    return apiSuccess({ assignments: await listAssignments(user, clientId) });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to list assignments');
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
      pathId?: string;
      clientId?: string;
      scope?: 'client' | 'group' | 'user';
      groupId?: string;
      uid?: string;
      mandatory?: boolean;
    };
    if (!body.pathId || !body.clientId || !body.scope) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'pathId, clientId and scope are required');
    }
    const assignment = await createAssignment(user, {
      pathId: body.pathId,
      clientId: body.clientId,
      scope: body.scope,
      groupId: body.groupId,
      uid: body.uid,
      mandatory: body.mandatory,
    });
    return apiSuccess({ assignment }, 201);
  } catch (error) {
    if ((error as Error)?.name === 'ValidationError') {
      return apiError('INVALID_REQUEST', 400, (error as Error).message);
    }
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to create assignment');
    }
  }
}

export async function DELETE(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return apiError('MISSING_REQUIRED_FIELD', 400, 'id is required');
    await deleteAssignment(user, id);
    return apiSuccess({ deleted: true });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to delete assignment');
    }
  }
}
