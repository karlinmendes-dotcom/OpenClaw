/**
 * Auditor de transferencia MPE — informe a partir de eventos OCC.
 *
 * Mapa de correlación:
 * - Antes: pipeline de diseño (Profiler→Investigator→Curator→Designer, prompts
 *   `MPE_*`) → ECA → outlines → generación OpenMAIC → sesión → Evaluator
 *   (`evaluateMpeLayerProgress` / `evaluateMpeOverall`) escribiendo `domain_verdict`.
 * - Este módulo: lee OCC (`listOccEvents` / `listOccEventsByStage`), construye
 *   `MpeTransferReport` (proxies de exposición, comprensión, HITL) y registra
 *   `transfer_signal` en fase `auditing`.
 * - Es el cierre observable del ciclo MPE respecto a transferencia; no genera contenido.
 * - Stub actual: heurísticas por conteo de eventos (no LLM).
 */

import type { MpeTransferReport } from '@/lib/mpe/types';
import type { OccEvent } from '@/lib/mpe/occ/types';
import { appendOccEvent, listOccEvents, listOccEventsByStage } from '@/lib/mpe/occ';

/**
 * Construye un informe de transferencia síncrono a partir de eventos OCC ya cargados.
 * Usa conteos de `layer_completed`, `domain_verdict` y HITL como proxies de impacto.
 * `pilotReady` si hay ≥4 capas completadas y ≥1 veredicto.
 *
 * @param input `ecaId` + lista de eventos OCC de la sesión/stage.
 * @returns `MpeTransferReport` (usado por `runTransferAudit` antes de persistir).
 */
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

/**
 * Ejecuta la auditoría de transferencia: carga eventos OCC, arma el reporte y
 * lo persiste como `transfer_signal` (fase `auditing`).
 *
 * @param input Sesión (y opcionalmente stage) + `ecaId` a auditar.
 * @returns Informe de transferencia persistido en OCC.
 */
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
