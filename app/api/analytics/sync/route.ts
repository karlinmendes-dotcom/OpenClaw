import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured, requireAdminDb } from '@/lib/firebase/admin';
import { handleApiAuthError, requireApiUser } from '@/lib/firebase/api-auth';
import { getLearningPathByClassroomId } from '@/lib/firebase/tenancy';
import { COLLECTIONS, type OccEventRecord, type ScorecardRecord } from '@/lib/firebase/types';
import { computeScorecard } from '@/lib/analytics/scorecard-agent';
import { loadLearningPath } from '@/lib/server/learning-context';
import { createLogger } from '@/lib/logger';
import { createHash } from 'crypto';

const log = createLogger('ApiAnalyticsSync');
export const runtime = 'nodejs';

interface IncomingOcc {
  id?: string;
  type?: string;
  timestamp?: number;
  sessionId?: string;
  payload?: Record<string, unknown>;
  [key: string]: unknown;
}

export async function POST(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return apiError('NOT_CONFIGURED', 503, 'Firebase Admin is not configured');
    }
    const user = await requireApiUser('learner');
    const body = (await request.json()) as {
      pathId?: string;
      classroomId?: string;
      events?: IncomingOcc[];
      quiz?: { attempted: number; correct: number; averageScore: number };
      progress?: {
        progress?: number;
        timeSpentMs?: number;
        scenesCompleted?: number;
        scenesTotal?: number;
        status?: ScorecardRecord['status'];
      };
    };

    let pathId = body.pathId?.trim();
    if (!pathId && body.classroomId) {
      const path = await getLearningPathByClassroomId(body.classroomId.trim());
      pathId = path?.id || `classroom-${body.classroomId.trim()}`;
    }
    if (!pathId) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'pathId or classroomId is required');
    }

    const clientId = user.clientId || 'shared';
    const groupIds = user.groupIds || [];
    const db = requireAdminDb();
    const now = Date.now();

    const written: string[] = [];
    for (const raw of body.events || []) {
      const createdAt = typeof raw.timestamp === 'number' ? raw.timestamp : now;
      const stable =
        raw.id ||
        createHash('sha1')
          .update(
            `${user.uid}|${pathId}|${raw.type || ''}|${createdAt}|${JSON.stringify(raw.payload || raw)}`,
          )
          .digest('hex')
          .slice(0, 28);
      const record: OccEventRecord = {
        id: stable,
        uid: user.uid,
        clientId,
        pathId,
        classroomId: body.classroomId,
        groupIds,
        createdAt,
        payload: {
          type: raw.type,
          sessionId: raw.sessionId,
          ...((raw.payload as Record<string, unknown>) || {}),
          ...Object.fromEntries(
            Object.entries(raw).filter(
              ([k]) => !['id', 'type', 'timestamp', 'sessionId', 'payload'].includes(k),
            ),
          ),
        },
      };
      await db.collection(COLLECTIONS.occEvents).doc(stable).set(record, { merge: true });
      written.push(stable);
    }

    const eventsSnap = await db
      .collection(COLLECTIONS.occEvents)
      .where('uid', '==', user.uid)
      .where('pathId', '==', pathId)
      .get();
    const events = eventsSnap.docs.map((d) => d.data() as OccEventRecord);

    const scorecardId = `${user.uid}_${pathId}`;
    const prevSnap = await db.collection(COLLECTIONS.scorecards).doc(scorecardId).get();
    const previous = prevSnap.exists ? (prevSnap.data() as ScorecardRecord) : null;
    const path = await loadLearningPath(pathId);

    const scorecard = computeScorecard({
      uid: user.uid,
      clientId,
      pathId,
      groupIds,
      path,
      events,
      quiz: body.quiz || previous?.quizSummary || null,
      progress: body.progress || null,
      previous,
    });

    await db.collection(COLLECTIONS.scorecards).doc(scorecardId).set(scorecard, { merge: true });

    return apiSuccess({
      writtenEventIds: written,
      scorecard,
      eventCount: events.length,
    });
  } catch (error) {
    try {
      return handleApiAuthError(error);
    } catch (e) {
      log.error(e);
      return apiError('INTERNAL_ERROR', 500, 'Failed to sync analytics');
    }
  }
}
