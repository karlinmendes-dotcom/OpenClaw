import { type NextRequest } from 'next/server';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { upsertLearningPath } from '@/lib/firebase/tenancy';
import {
  buildRequestOrigin,
  isValidClassroomId,
  persistClassroom,
  readClassroom,
} from '@/lib/server/classroom-storage';
import type { Scene, Stage } from '@/lib/types/stage';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiPublishPath');
export const runtime = 'nodejs';

/**
 * Publishes an existing classroom as an assignable learning path.
 * Accepts either a full stage+scenes payload (from the admin's IndexedDB)
 * or a classroomId already on the server.
 */
export async function POST(request: NextRequest) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const body = (await request.json()) as {
      classroomId?: string;
      stage?: Stage;
      scenes?: Scene[];
      title?: string;
      summary?: string;
      status?: 'draft' | 'published' | 'archived';
      priority?: number;
    };

    let classroomId = body.classroomId?.trim();
    let stage = body.stage;
    let scenes = body.scenes;

    if (stage && scenes) {
      classroomId = stage.id || classroomId;
      if (!classroomId || !isValidClassroomId(classroomId)) {
        return apiError('INVALID_REQUEST', 400, 'Invalid classroom id');
      }
      const baseUrl = buildRequestOrigin(request);
      await persistClassroom(
        { id: classroomId, stage: { ...stage, id: classroomId }, scenes },
        baseUrl,
      );
    } else if (classroomId) {
      if (!isValidClassroomId(classroomId)) {
        return apiError('INVALID_REQUEST', 400, 'Invalid classroom id');
      }
      const existing = await readClassroom(classroomId);
      if (!existing) {
        return apiError('NOT_FOUND', 404, 'Classroom not found on server');
      }
      stage = existing.stage;
      scenes = existing.scenes;
    } else {
      return apiError(
        'MISSING_REQUIRED_FIELD',
        400,
        'Provide stage+scenes or an existing classroomId',
      );
    }

    const title = (body.title || stage?.name || 'Ruta sin título').trim();
    const summary = (body.summary || stage?.description || '').trim();
    const pathId = `classroom-${classroomId}`;

    const path = await upsertLearningPath(user, {
      id: pathId,
      title,
      summary,
      operationalProblem: summary,
      evidenceRefs: [],
      transferCriteria: [],
      owner: 'operaciones',
      ownerLabel: 'Operaciones',
      requirementPrompt: summary || title,
      tags: stage?.mpeMode ? ['mpe'] : [],
      priority: typeof body.priority === 'number' ? body.priority : 50,
      status: body.status ?? 'published',
      clientId: user.role === 'platform_admin' ? null : user.clientId,
      classroomId,
    });

    return apiSuccess({ path, classroomId }, 201);
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to publish classroom as path');
    }
  }
}
