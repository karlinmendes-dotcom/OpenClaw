import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured, requireAdminDb } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { COLLECTIONS, type LearningPathRecord, type ScorecardRecord } from '@/lib/firebase/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiDashboardMe');
export const runtime = 'nodejs';

export async function GET() {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('learner');
    const db = requireAdminDb();

    const snap = await db
      .collection(COLLECTIONS.scorecards)
      .where('uid', '==', user.uid)
      .orderBy('updatedAt', 'desc')
      .limit(50)
      .get();

    const scorecards = snap.docs.map((d) => d.data() as ScorecardRecord);
    const pathIds = [...new Set(scorecards.map((s) => s.pathId))];
    const pathTitles: Record<string, string> = {};

    await Promise.all(
      pathIds.map(async (pathId) => {
        const pathSnap = await db.collection(COLLECTIONS.learningPaths).doc(pathId).get();
        if (pathSnap.exists) {
          const path = pathSnap.data() as LearningPathRecord;
          pathTitles[pathId] = path.title || path.summary || pathId;
        } else {
          pathTitles[pathId] = pathId;
        }
      }),
    );

    return apiSuccess({
      scorecards: scorecards.map((s) => ({
        ...s,
        pathTitle: pathTitles[s.pathId] || s.pathId,
      })),
    });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to load dashboard');
    }
  }
}
