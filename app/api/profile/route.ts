import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured, requireAdminDb } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import {
  COLLECTIONS,
  LEARNING_CONTEXT_MAX_CHARS,
  NICKNAME_MAX_CHARS,
  type UserRecord,
} from '@/lib/firebase/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiProfile');
export const runtime = 'nodejs';

/** Read the signed-in user's Firestore profile (including learningContext). */
export async function GET() {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('learner');
    const db = requireAdminDb();
    const snap = await db.collection(COLLECTIONS.users).doc(user.uid).get();
    if (!snap.exists) {
      return apiError('NOT_FOUND', 404, 'User profile not found');
    }
    return apiSuccess({ profile: snap.data() as UserRecord });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to load profile');
    }
  }
}

/** Update display fields. Authoring context is admin path metadata — not for learners. */
export async function PATCH(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('learner');
    const body = (await request.json()) as {
      learningContext?: string;
      displayName?: string | null;
    };

    const updates: Record<string, unknown> = { updatedAt: Date.now() };
    // Long authoring context is only for staff who generate paths (home FreeRequestPanel).
    if (typeof body.learningContext === 'string') {
      if (user.role === 'learner') {
        return apiError(
          'FORBIDDEN',
          403,
          'Authoring context is configured in Admin → Rutas, not by learners',
        );
      }
      updates.learningContext = body.learningContext.slice(0, LEARNING_CONTEXT_MAX_CHARS);
      updates.learningContextUpdatedAt = Date.now();
    }
    if (body.displayName !== undefined) {
      const name =
        body.displayName === null ? null : String(body.displayName).slice(0, NICKNAME_MAX_CHARS);
      updates.displayName = name;
    }

    const db = requireAdminDb();
    await db.collection(COLLECTIONS.users).doc(user.uid).set(updates, { merge: true });
    const snap = await db.collection(COLLECTIONS.users).doc(user.uid).get();
    return apiSuccess({ profile: snap.data() as UserRecord });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to update profile');
    }
  }
}
