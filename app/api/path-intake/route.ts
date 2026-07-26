import { apiError, apiSuccess } from '@/lib/server/api-response';
import { getAdminStorage, isAdminConfigured, requireAdminDb } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { canAccessClassroom, getLearningPathByClassroomId } from '@/lib/firebase/tenancy';
import {
  COLLECTIONS,
  LEARNING_CONTEXT_MAX_CHARS,
  type PathIntakeRecord,
} from '@/lib/firebase/types';
import { loadLearningPath, loadPathIntake } from '@/lib/server/learning-context';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiPathIntake');
export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('learner');
    const url = new URL(request.url);
    const pathId = url.searchParams.get('pathId')?.trim();
    if (!pathId) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'pathId is required');
    }
    const intake = await loadPathIntake(user.uid, pathId);
    return apiSuccess({ intake });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to load path intake');
    }
  }
}

/**
 * Upsert path intake. Accepts JSON with optional base64 files:
 * { pathId, contextText, files?: [{ name, contentType, base64 }] }
 */
export async function POST(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('learner');
    if (!user.clientId && user.role !== 'platform_admin') {
      return apiError('FORBIDDEN', 403, 'User is not assigned to a client');
    }

    const body = (await request.json()) as {
      pathId?: string;
      classroomId?: string;
      contextText?: string;
      files?: Array<{ name?: string; contentType?: string; base64?: string }>;
    };

    let pathId = body.pathId?.trim();
    if (!pathId && body.classroomId) {
      const path = await getLearningPathByClassroomId(body.classroomId.trim());
      pathId = path?.id;
    }
    if (!pathId) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'pathId or classroomId is required');
    }

    const path = await loadLearningPath(pathId);
    if (!path) {
      return apiError('NOT_FOUND', 404, 'Learning path not found');
    }
    if (path.classroomId) {
      const allowed = await canAccessClassroom(user, path.classroomId);
      if (!allowed && user.role === 'learner') {
        return apiError('FORBIDDEN', 403, 'You do not have access to this path');
      }
    }

    const clientId = user.clientId || path.clientId || 'shared';
    const contextText = (body.contextText || '').slice(0, LEARNING_CONTEXT_MAX_CHARS);
    const filePaths: string[] = [];
    const extractChunks: string[] = [];

    const storage = getAdminStorage();
    if (storage && body.files?.length) {
      const bucket = storage.bucket();
      for (const [index, file] of body.files.slice(0, 5).entries()) {
        if (!file.base64 || !file.name) continue;
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
        const objectPath = `clients/${clientId}/intakes/${user.uid}/${pathId}/${Date.now()}_${index}_${safeName}`;
        const buffer = Buffer.from(file.base64, 'base64');
        await bucket.file(objectPath).save(buffer, {
          contentType: file.contentType || 'application/octet-stream',
          resumable: false,
        });
        filePaths.push(objectPath);

        const lower = safeName.toLowerCase();
        if (lower.endsWith('.txt') || lower.endsWith('.md')) {
          extractChunks.push(`### ${safeName}\n\n${buffer.toString('utf8').slice(0, 20_000)}`);
        }
      }
    }

    const now = Date.now();
    const id = `${user.uid}_${pathId}`;
    const existing = await loadPathIntake(user.uid, pathId);
    const record: PathIntakeRecord = {
      id,
      uid: user.uid,
      pathId,
      clientId,
      contextText,
      filePaths: [...(existing?.filePaths ?? []), ...filePaths],
      extractedText: [existing?.extractedText, ...extractChunks].filter(Boolean).join('\n\n') || undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const db = requireAdminDb();
    await db.collection(COLLECTIONS.pathIntakes).doc(id).set(record, { merge: true });
    return apiSuccess({ intake: record }, existing ? 200 : 201);
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to save path intake');
    }
  }
}
