import { apiError } from '@/lib/server/api-response';
import { createLogger } from '@/lib/logger';

const log = createLogger('ApiPathIntake');
export const runtime = 'nodejs';

/**
 * Deprecated: path authoring context belongs in Admin → Rutas
 * (`LearningPathRecord.authoringContext`), not a learner gate.
 */
export async function GET() {
  log.warn('Deprecated /api/path-intake GET called');
  return apiError(
    'NOT_FOUND',
    410,
    'Path intake moved to Admin → Rutas (authoring context)',
  );
}

export async function POST() {
  log.warn('Deprecated /api/path-intake POST called');
  return apiError(
    'NOT_FOUND',
    410,
    'Path intake moved to Admin → Rutas (authoring context)',
  );
}
