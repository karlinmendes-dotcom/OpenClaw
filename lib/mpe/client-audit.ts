'use client';

import { exportOccSession, listOccEventsByStage } from '@/lib/mpe/occ';
import { runTransferAudit } from '@/lib/mpe/agents/auditor';

/** Client helper: export OCC JSON for a session. */
export async function exportMpeOcc(sessionId: string) {
  return exportOccSession(sessionId);
}

/** Client helper: run auditor stub for a stage. */
export async function auditMpeStage(input: {
  sessionId: string;
  stageId: string;
  ecaId: string;
}) {
  const local = await runTransferAudit(input);
  const events = await listOccEventsByStage(input.stageId);
  // Also round-trip through API for server-side report shape consistency
  const res = await fetch('/api/mpe/occ', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'audit',
      sessionId: input.sessionId,
      ecaId: input.ecaId,
      events,
    }),
  });
  if (!res.ok) return local;
  const data = await res.json();
  return data.data?.report || local;
}
