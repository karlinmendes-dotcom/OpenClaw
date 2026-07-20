/**
 * MPE Auditor de Transferencia (Agent 8) — stub report from OCC events.
 */

import type { MpeTransferReport } from '@/lib/mpe/types';
import type { OccEvent } from '@/lib/mpe/occ/types';
import { appendOccEvent, listOccEvents, listOccEventsByStage } from '@/lib/mpe/occ';

export function buildTransferReportFromEvents(input: {
  ecaId: string;
  events: OccEvent[];
}): MpeTransferReport {
  const layerCompletions = input.events.filter((e) => e.type === 'layer_completed');
  const verdicts = input.events.filter((e) => e.type === 'domain_verdict');
  const hitl = input.events.filter((e) => e.type === 'hitl_pause' || e.type === 'hitl_resolved');

  const summary = [
    `Eventos OCC: ${input.events.length}`,
    `Capas completadas: ${layerCompletions.length}`,
    `Veredictos: ${verdicts.length}`,
    `Puntos HITL: ${hitl.length}`,
  ].join('. ');

  return {
    ecaId: input.ecaId,
    summary,
    impactCorrelates: [
      'Compleción de capas MPE (proxy de exposición)',
      'Veredictos de dominio por capa (proxy de comprensión)',
      'HITL organizacional (proxy de validación de evidencia)',
    ],
    pilotReady: layerCompletions.length >= 4 && verdicts.length >= 1,
    generatedAt: Date.now(),
  };
}

export async function runTransferAudit(input: {
  sessionId: string;
  stageId?: string;
  ecaId: string;
}): Promise<MpeTransferReport> {
  const events = input.stageId
    ? await listOccEventsByStage(input.stageId)
    : await listOccEvents(input.sessionId);

  const report = buildTransferReportFromEvents({ ecaId: input.ecaId, events });

  await appendOccEvent({
    sessionId: input.sessionId,
    stageId: input.stageId,
    ecaId: input.ecaId,
    type: 'transfer_signal',
    phase: 'auditing',
    payload: { report },
  });

  return report;
}
