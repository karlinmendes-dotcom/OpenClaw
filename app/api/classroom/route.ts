import { type NextRequest } from 'next/server';
import { randomUUID } from 'crypto';
import { apiSuccess, apiError, API_ERROR_CODES } from '@/lib/server/api-response';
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
import { isAdminConfigured } from '@/lib/firebase/admin';
import { getSessionUser } from '@/lib/firebase/session';
import { canAccessClassroom } from '@/lib/firebase/tenancy';
import { createLogger } from '@/lib/logger';

const log = createLogger('Classroom API');

export const runtime = 'nodejs';

interface ClassroomAsset {
  path?: string;
  contentType?: string;
  base64?: string;
}

async function uploadClassroomAssets(
  classroomId: string,
  assets: ClassroomAsset[] | undefined,
  clientId: string | null,
): Promise<number> {
  if (!assets?.length) return 0;
  if (!isClassroomPackageStorageAvailable()) {
    log.warn('Classroom assets provided but Storage is unavailable; skipping asset upload');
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
      log.warn(`Failed to upload classroom asset ${relativePath}:`, error);
    }
  }
  return uploaded;
}

export async function POST(request: NextRequest) {
  let stageId: string | undefined;
  let sceneCount: number | undefined;
  try {
    if (isAdminConfigured()) {
      const user = await getSessionUser();
      if (!user) {
        return apiError(API_ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }
      if (user.role === 'learner') {
        return apiError(API_ERROR_CODES.FORBIDDEN, 403, 'Learners cannot persist classrooms');
      }
    }

    const body = (await request.json()) as {
      stage?: Stage;
      scenes?: Scene[];
      clientId?: string | null;
      assets?: Array<{ path?: string; contentType?: string; base64?: string }>;
    };
    const { stage, scenes, clientId, assets } = body;
    stageId = stage?.id;
    sceneCount = scenes?.length;

    if (!stage || !scenes) {
      return apiError(
        API_ERROR_CODES.MISSING_REQUIRED_FIELD,
        400,
        'Missing required fields: stage, scenes',
      );
    }

    const id = stage.id || randomUUID();
    if (!isValidClassroomId(id)) {
      return apiError(API_ERROR_CODES.INVALID_REQUEST, 400, 'Invalid classroom id');
    }

    const baseUrl = buildRequestOrigin(request);
    const user = isAdminConfigured() ? await getSessionUser() : null;
    const resolvedClientId =
      clientId !== undefined
        ? clientId
        : user?.role === 'platform_admin'
          ? null
          : (user?.clientId ?? null);

    const assetCount = await uploadClassroomAssets(id, assets, resolvedClientId);

    const persisted = await persistClassroom(
      { id, stage: { ...stage, id }, scenes },
      baseUrl,
      { clientId: resolvedClientId },
    );

    return apiSuccess(
      {
        id: persisted.id,
        url: persisted.url,
        packagePath: persisted.packagePath ?? null,
        assetCount,
      },
      201,
    );
  } catch (error) {
    log.error(
      `Classroom storage failed [stageId=${stageId ?? 'unknown'}, scenes=${sceneCount ?? 0}]:`,
      error,
    );
    return apiError(
      API_ERROR_CODES.INTERNAL_ERROR,
      500,
      'Failed to store classroom',
      error instanceof Error ? error.message : String(error),
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id');

    if (!id) {
      return apiError(
        API_ERROR_CODES.MISSING_REQUIRED_FIELD,
        400,
        'Missing required parameter: id',
      );
    }

    if (!isValidClassroomId(id)) {
      return apiError(API_ERROR_CODES.INVALID_REQUEST, 400, 'Invalid classroom id');
    }

    if (isAdminConfigured()) {
      const user = await getSessionUser();
      if (!user) {
        return apiError(API_ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }
      const allowed = await canAccessClassroom(user, id);
      if (!allowed) {
        return apiError(API_ERROR_CODES.FORBIDDEN, 403, 'You do not have access to this classroom');
      }
    }

    const classroom = await readClassroom(id);
    if (!classroom) {
      return apiError(API_ERROR_CODES.NOT_FOUND, 404, 'Classroom not found');
    }

    return apiSuccess({ classroom });
  } catch (error) {
    log.error(
      `Classroom retrieval failed [id=${request.nextUrl.searchParams.get('id') ?? 'unknown'}]:`,
      error,
    );
    return apiError(
      API_ERROR_CODES.INTERNAL_ERROR,
      500,
      'Failed to retrieve classroom',
      error instanceof Error ? error.message : String(error),
    );
  }
}
