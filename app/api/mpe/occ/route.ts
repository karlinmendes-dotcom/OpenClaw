/**
 * OCC export + transfer audit stub (server-safe JSON helpers).
 * Client OCC lives in IndexedDB; this endpoint accepts posted events for export/audit.
 */

import { NextRequest } from 'next/server';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { buildTransferReportFromEvents } from '@/lib/mpe/agents/auditor';
import type { OccEvent } from '@/lib/mpe/occ/types';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: 'export' | 'audit';
      sessionId?: string;
      ecaId?: string;
      events?: OccEvent[];
    };

    if (!body.events || !Array.isArray(body.events)) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'events[] is required');
    }

    if (body.action === 'audit') {
      if (!body.ecaId) {
        return apiError('MISSING_REQUIRED_FIELD', 400, 'ecaId is required for audit');
      }
      const report = buildTransferReportFromEvents({
        ecaId: body.ecaId,
        events: body.events,
      });
      return apiSuccess({ report, eventCount: body.events.length });
    }

    return apiSuccess({
      sessionId: body.sessionId || body.events[0]?.sessionId || null,
      exportedAt: Date.now(),
      events: body.events,
    });
  } catch (error) {
    return apiError(
      'INTERNAL_ERROR',
      500,
      error instanceof Error ? error.message : 'OCC export failed',
    );
  }
}
