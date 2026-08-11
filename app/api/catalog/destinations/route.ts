import { apiError, apiSuccess } from '@/lib/server/api-response';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { getSessionUser } from '@/lib/firebase/session';
import { listVisiblePathsForUser } from '@/lib/firebase/tenancy';
import type { LearningPathRecord } from '@/lib/firebase/types';
import { listKnowledgeDestinations } from '@/lib/mpe/destinations';
import type { KnowledgeDestination } from '@/lib/mpe/destinations/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiCatalog');
export const runtime = 'nodejs';

function toDestination(path: LearningPathRecord): KnowledgeDestination {
  return {
    id: path.id,
    title: path.title,
    summary: path.summary,
    operationalProblem: path.operationalProblem,
    evidenceRefs: path.evidenceRefs,
    transferCriteria: path.transferCriteria,
    owner: path.owner as KnowledgeDestination['owner'],
    ownerLabel: path.ownerLabel,
    requirementPrompt: path.requirementPrompt,
    tags: path.tags,
    priority: path.priority,
    ...(path.classroomId ? { classroomId: path.classroomId } : {}),
    ...(path.brandProfile ? { brandProfile: path.brandProfile } : {}),
    ...(path.authoringExtractedText
      ? { authoringExtractedText: path.authoringExtractedText }
      : {}),
  };
}

/**
 * Learner-facing catalog.
 * - Firebase off → hardcoded seed (dev/local mode).
 * - platform_admin → published paths; falls back to seed if the library is empty.
 * - everyone else → only assigned paths (may be empty).
 */
export async function GET() {
  try {
    if (!isAdminConfigured()) {
      return apiSuccess({
        source: 'seed',
        destinations: listKnowledgeDestinations(),
      });
    }

    const user = await getSessionUser();
    if (!user) {
      return apiError('UNAUTHENTICATED', 401, 'Authentication required');
    }

    const paths = await listVisiblePathsForUser(user);
    return apiSuccess({
      source: 'firestore',
      destinations: paths.map(toDestination),
    });
  } catch (error) {
    log.error(error);
    return apiError('INTERNAL_ERROR', 500, 'Failed to load catalog');
  }
}
