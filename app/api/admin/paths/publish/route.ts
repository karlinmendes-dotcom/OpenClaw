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
import {
  isClassroomPackageStorageAvailable,
  uploadClassroomAsset,
} from '@/lib/firebase/classroom-package';
import type { Scene, Stage } from '@/lib/types/stage';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiPublishPath');
export const runtime = 'nodejs';

interface PublishAsset {
  path?: string;
  contentType?: string;
  base64?: string;
}

/**
 * Publishes an existing classroom as an assignable learning path.
 * Accepts either a full stage+scenes payload (from the admin's IndexedDB)
 * or a classroomId already on the server. Always syncs the package to
 * Firebase Storage when Admin is configured.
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
      assets?: PublishAsset[];
      operationalProblem?: string;
      requirementPrompt?: string;
      evidenceRefs?: string[];
      transferCriteria?: string[];
      authoringContext?: string;
    };

    let classroomId = body.classroomId?.trim();
    let stage = body.stage;
    let scenes = body.scenes;

    if (stage && scenes) {
      classroomId = stage.id || classroomId;
      if (!classroomId || !isValidClassroomId(classroomId)) {
        return apiError('INVALID_REQUEST', 400, 'Invalid classroom id');
      }
    } else if (classroomId) {
      if (!isValidClassroomId(classroomId)) {
        return apiError('INVALID_REQUEST', 400, 'Invalid classroom id');
      }
      const existing = await readClassroom(classroomId);
      if (!existing) {
        return apiError('NOT_FOUND', 404, 'Classroom not found on server or Storage');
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

    const clientId = user.role === 'platform_admin' ? null : user.clientId;
    const baseUrl = buildRequestOrigin(request);

    // Upload IndexedDB media/audio before persisting JSON so URLs resolve.
    const assetCount = await uploadPublishAssets(classroomId!, body.assets, clientId);

    const persisted = await persistClassroom(
      {
        id: classroomId!,
        stage: { ...(stage as Stage), id: classroomId! },
        scenes: scenes as Scene[],
      },
      baseUrl,
      { clientId },
    );

    const title = (body.title || stage?.name || 'Ruta sin título').trim();
    const summary = (body.summary || stage?.description || '').trim();
    const pathId = `classroom-${classroomId}`;

    // Preserve admin-authored path metadata across republish/sync.
    const { loadLearningPath } = await import('@/lib/server/learning-context');
    const existing = await loadLearningPath(pathId);

    const path = await upsertLearningPath(user, {
      id: pathId,
      title,
      summary,
      operationalProblem:
        (typeof body.operationalProblem === 'string' && body.operationalProblem.trim()) ||
        existing?.operationalProblem ||
        summary,
      evidenceRefs: Array.isArray(body.evidenceRefs)
        ? body.evidenceRefs
        : (existing?.evidenceRefs ?? []),
      transferCriteria: Array.isArray(body.transferCriteria)
        ? body.transferCriteria
        : (existing?.transferCriteria ?? []),
      owner: existing?.owner || 'operaciones',
      ownerLabel: existing?.ownerLabel || 'Operaciones',
      requirementPrompt:
        (typeof body.requirementPrompt === 'string' && body.requirementPrompt.trim()) ||
        existing?.requirementPrompt ||
        summary ||
        title,
      tags: stage?.mpeMode ? ['mpe'] : existing?.tags || [],
      priority: typeof body.priority === 'number' ? body.priority : (existing?.priority ?? 50),
      status: body.status ?? existing?.status ?? 'published',
      clientId,
      classroomId,
      packagePath: persisted.packagePath,
      authoringContext:
        (typeof body.authoringContext === 'string' && body.authoringContext.trim()) ||
        existing?.authoringContext,
      authoringFilePaths: existing?.authoringFilePaths,
      authoringExtractedText: existing?.authoringExtractedText,
      brandProfile: existing?.brandProfile,
    });

    return apiSuccess(
      { path, classroomId, packagePath: persisted.packagePath, assetCount },
      201,
    );
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to publish classroom as path');
    }
  }
}

async function uploadPublishAssets(
  classroomId: string,
  assets: PublishAsset[] | undefined,
  clientId: string | null,
): Promise<number> {
  if (!assets?.length) return 0;
  if (!isClassroomPackageStorageAvailable()) {
    log.warn('Publish assets provided but Storage is unavailable; skipping asset upload');
    return 0;
  }

  let uploaded = 0;
  for (const asset of assets) {
    const relativePath = asset.path?.replace(/^\/+/, '');
    if (!relativePath || relativePath.includes('..')) continue;
    if (!relativePath.startsWith('media/') && !relativePath.startsWith('audio/')) continue;
    if (!asset.base64) continue;

    try {
      const buffer = Buffer.from(asset.base64, 'base64');
      await uploadClassroomAsset(classroomId, relativePath, buffer, clientId);
      uploaded += 1;
    } catch (error) {
      log.warn(`Failed to upload publish asset ${relativePath}:`, error);
    }
  }
  return uploaded;
}
