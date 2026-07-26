import { type NextRequest } from 'next/server';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { isValidClassroomId } from '@/lib/server/classroom-storage';
import {
  isClassroomPackageStorageAvailable,
  uploadClassroomAsset,
} from '@/lib/firebase/classroom-package';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiClassroomAssets');
export const runtime = 'nodejs';
export const maxDuration = 60;

/** Soft cap under Vercel’s ~4.5MB request body (base64 expands ~4/3). */
const MAX_ASSET_BASE64_CHARS = 3_200_000;

interface AssetBody {
  path?: string;
  contentType?: string;
  base64?: string;
}

/**
 * Upload one (or a few small) classroom media/audio assets to Firebase Storage.
 * Used by publish + persist flows so the JSON body never exceeds Vercel’s 413 limit.
 */
export async function POST(request: NextRequest) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const body = (await request.json()) as {
      classroomId?: string;
      assets?: AssetBody[];
      asset?: AssetBody;
    };

    const classroomId = body.classroomId?.trim();
    if (!classroomId || !isValidClassroomId(classroomId)) {
      return apiError('INVALID_REQUEST', 400, 'Invalid classroom id');
    }

    const assets = body.assets?.length
      ? body.assets
      : body.asset
        ? [body.asset]
        : [];
    if (!assets.length) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'asset or assets is required');
    }

    if (!isClassroomPackageStorageAvailable()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Storage is not available');
    }

    const clientId = user.role === 'platform_admin' ? null : user.clientId;
    let uploaded = 0;
    const errors: string[] = [];

    for (const asset of assets) {
      const relativePath = asset.path?.replace(/^\/+/, '');
      if (!relativePath || relativePath.includes('..')) {
        errors.push(`invalid path: ${asset.path || '(empty)'}`);
        continue;
      }
      if (!relativePath.startsWith('media/') && !relativePath.startsWith('audio/')) {
        errors.push(`path must start with media/ or audio/: ${relativePath}`);
        continue;
      }
      if (!asset.base64) {
        errors.push(`missing base64: ${relativePath}`);
        continue;
      }
      if (asset.base64.length > MAX_ASSET_BASE64_CHARS) {
        errors.push(
          `asset too large for single upload (${Math.round(asset.base64.length / 1024)}KB base64): ${relativePath}`,
        );
        continue;
      }

      try {
        const buffer = Buffer.from(asset.base64, 'base64');
        await uploadClassroomAsset(classroomId, relativePath, buffer, clientId);
        uploaded += 1;
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        log.warn(`Failed to upload ${relativePath}:`, error);
        errors.push(`${relativePath}: ${msg}`);
      }
    }

    return apiSuccess({ classroomId, uploaded, errors });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to upload classroom assets');
    }
  }
}
