import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured, requireAdminDb } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { canReadClientDashboards } from '@/lib/firebase/roles';
import {
  COLLECTIONS,
  type LearningPathRecord,
  type ScorecardRecord,
  type UserRecord,
} from '@/lib/firebase/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiDashboardTeam');
export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('manager');
    const url = new URL(request.url);
    const clientId = (url.searchParams.get('clientId') || user.clientId || '').trim();
    const groupId = url.searchParams.get('groupId')?.trim() || '';
    const uidFilter = url.searchParams.get('uid')?.trim() || '';

    if (!clientId) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'clientId is required');
    }
    if (!canReadClientDashboards(user, clientId)) {
      return apiError('FORBIDDEN', 403, 'Cannot read dashboards for this client');
    }

    const db = requireAdminDb();
    let snap;
    if (groupId) {
      snap = await db
        .collection(COLLECTIONS.scorecards)
        .where('clientId', '==', clientId)
        .where('groupIds', 'array-contains', groupId)
        .orderBy('updatedAt', 'desc')
        .limit(200)
        .get();
    } else {
      snap = await db
        .collection(COLLECTIONS.scorecards)
        .where('clientId', '==', clientId)
        .orderBy('updatedAt', 'desc')
        .limit(200)
        .get();
    }

    let scorecards = snap.docs.map((d) => d.data() as ScorecardRecord);
    if (uidFilter) {
      scorecards = scorecards.filter((s) => s.uid === uidFilter);
    }

    const uids = [...new Set(scorecards.map((s) => s.uid))];
    const pathIds = [...new Set(scorecards.map((s) => s.pathId))];
    const users: Record<string, { email?: string; displayName?: string | null }> = {};
    const pathTitles: Record<string, string> = {};

    await Promise.all([
      ...uids.map(async (uid) => {
        const uSnap = await db.collection(COLLECTIONS.users).doc(uid).get();
        if (uSnap.exists) {
          const u = uSnap.data() as UserRecord;
          users[uid] = {
            email: u.email ?? undefined,
            displayName: u.displayName ?? undefined,
          };
        }
      }),
      ...pathIds.map(async (pathId) => {
        const pathSnap = await db.collection(COLLECTIONS.learningPaths).doc(pathId).get();
        if (pathSnap.exists) {
          const path = pathSnap.data() as LearningPathRecord;
          pathTitles[pathId] = path.title || path.summary || pathId;
        } else {
          pathTitles[pathId] = pathId;
        }
      }),
    ]);

    return apiSuccess({
      clientId,
      groupId: groupId || null,
      scorecards: scorecards.map((s) => ({
        ...s,
        pathTitle: pathTitles[s.pathId] || s.pathId,
        userEmail: users[s.uid]?.email,
        userDisplayName: users[s.uid]?.displayName,
      })),
    });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to load team dashboard');
    }
  }
}
