import { randomUUID } from 'node:crypto';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import {
  deleteLearningPath,
  listLearningPaths,
  upsertLearningPath,
} from '@/lib/firebase/tenancy';
import type { LearningPathRecord } from '@/lib/firebase/types';
import { loadLearningPath } from '@/lib/server/learning-context';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiPaths');
export const runtime = 'nodejs';

export async function GET() {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const paths = await listLearningPaths(user);
    return apiSuccess({ paths });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to list paths');
    }
  }
}

export async function POST(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('client_admin');
    const body = (await request.json()) as Partial<LearningPathRecord> & {
      brandProfile?: LearningPathRecord['brandProfile'] | null;
    };

    const id = body.id?.trim();
    // Partial update (e.g. brandProfile only) when the path already exists
    if (id && (!body.title?.trim() || !body.requirementPrompt?.trim())) {
      const existing = await loadLearningPath(id);
      if (!existing) {
        return apiError(
          'MISSING_REQUIRED_FIELD',
          400,
          'title and requirementPrompt are required for new paths',
        );
      }
      const path = await upsertLearningPath(user, {
        ...existing,
        ...(body.brandProfile !== undefined
          ? { brandProfile: body.brandProfile || undefined }
          : {}),
        ...(typeof body.authoringContext === 'string'
          ? { authoringContext: body.authoringContext.trim().slice(0, 12_000) }
          : {}),
        ...(typeof body.authoringExtractedText === 'string'
          ? { authoringExtractedText: body.authoringExtractedText }
          : {}),
        ...(Array.isArray(body.authoringFilePaths)
          ? { authoringFilePaths: body.authoringFilePaths.map((s) => String(s)) }
          : {}),
      });
      return apiSuccess({ path });
    }

    if (!body.title?.trim() || !body.requirementPrompt?.trim()) {
      return apiError(
        'MISSING_REQUIRED_FIELD',
        400,
        'title and requirementPrompt are required',
      );
    }

    const pathId = id || `path-${randomUUID().slice(0, 8)}`;
    const clientId =
      body.clientId === undefined
        ? user.role === 'platform_admin'
          ? null
          : user.clientId
        : body.clientId;

    const path = await upsertLearningPath(user, {
      id: pathId,
      title: body.title.trim(),
      summary: body.summary?.trim() ?? '',
      operationalProblem: body.operationalProblem?.trim() ?? '',
      evidenceRefs: Array.isArray(body.evidenceRefs)
        ? body.evidenceRefs.map((s) => String(s).trim()).filter(Boolean)
        : [],
      transferCriteria: Array.isArray(body.transferCriteria)
        ? body.transferCriteria.map((s) => String(s).trim()).filter(Boolean)
        : [],
      owner: body.owner?.trim() || 'operaciones',
      ownerLabel: body.ownerLabel?.trim() || 'Operaciones',
      requirementPrompt: body.requirementPrompt.trim(),
      tags: Array.isArray(body.tags)
        ? body.tags.map((s) => String(s).trim()).filter(Boolean)
        : [],
      priority: typeof body.priority === 'number' ? body.priority : 50,
      status: body.status === 'published' || body.status === 'archived' ? body.status : 'draft',
      clientId: clientId ?? null,
      authoringContext:
        typeof body.authoringContext === 'string'
          ? body.authoringContext.trim().slice(0, 12_000)
          : body.authoringContext,
      authoringFilePaths: Array.isArray(body.authoringFilePaths)
        ? body.authoringFilePaths.map((s) => String(s))
        : body.authoringFilePaths,
      authoringExtractedText:
        typeof body.authoringExtractedText === 'string'
          ? body.authoringExtractedText
          : body.authoringExtractedText,
      brandProfile:
        body.brandProfile === null
          ? undefined
          : body.brandProfile !== undefined
            ? body.brandProfile
            : undefined,
      classroomId: body.classroomId,
      packagePath: body.packagePath,
    });
    return apiSuccess({ path }, body.id ? 200 : 201);
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to save path');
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
    await deleteLearningPath(user, id);
    return apiSuccess({ deleted: true });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to delete path');
    }
  }
}
