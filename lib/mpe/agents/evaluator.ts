/**
 * Evaluador MPE post-sesión (veredictos de dominio + escritura OCC).
 *
 * Mapa de correlación:
 * - Antes en el pipeline: diseño (Profiler→Investigator→Curator→Designer / prompts
 *   `MPE_PROFILER`…`MPE_DESIGNER`) → ECA → `ecaToSceneOutlines` → generación OpenMAIC
 *   → ejecución de la sesión por el aprendiz.
 * - Este módulo (runtime): registra progreso por capa y agrega veredicto overall;
 *   persiste eventos `domain_verdict` en OCC (`appendOccEvent`, fase `evaluating`).
 * - Después: Auditor de transferencia (`auditor.ts`) lee eventos OCC (incl. estos
 *   veredictos) y emite `transfer_signal` / `MpeTransferReport`.
 * - No usa prompts `MPE_*` de diseño; opera sobre señales de sesión ya ocurridas.
 */

import type { MpeDomainVerdict, MpeLayer } from '@/lib/mpe/types';
import { appendOccEvent } from '@/lib/mpe/occ';

/**
 * Evalúa el progreso en una capa MPE (panorámica / conceptual / focal / integrativa).
 * Normaliza `score` a [0,1], agenda recuperación si no hay mastery, y escribe OCC.
 *
 * @param input Sesión/stage, capa, mastered, score, notes; `scheduleRecoveryMs` opcional.
 * @returns `MpeDomainVerdict` de la capa (antes → agregado overall / Auditor).
 */
export async function evaluateMpeLayerProgress(input: {
  sessionId: string;
  stageId: string;
  ecaId?: string;
  layer: MpeLayer;
  mastered: boolean;
  score: number;
  notes: string;
  scheduleRecoveryMs?: number;
}): Promise<MpeDomainVerdict> {
  const verdict: MpeDomainVerdict = {
    layer: input.layer,
    mastered: input.mastered,
    score: Math.max(0, Math.min(1, input.score)),
    notes: input.notes,
    recoveryScheduledAt:
      !input.mastered && input.scheduleRecoveryMs
        ? Date.now() + input.scheduleRecoveryMs
        : !input.mastered
          ? Date.now() + 1000 * 60 * 60 * 24
          : undefined,
  };

  await appendOccEvent({
    sessionId: input.sessionId,
    stageId: input.stageId,
    ecaId: input.ecaId,
    type: 'domain_verdict',
    phase: 'evaluating',
    layer: input.layer,
    payload: { ...verdict },
  });

  return verdict;
}

/**
 * Agrega veredictos por capa en un veredicto overall de dominio.
 * Mastery global: todas las capas mastered y promedio ≥ 0.7; si no, agenda recuperación.
 * También escribe evento OCC `domain_verdict` (layer `overall`).
 *
 * @param input Veredictos de capa previos (típicamente de `evaluateMpeLayerProgress`).
 * @returns Veredicto overall (después → Auditor OCC).
 */
export async function evaluateMpeOverall(input: {
  sessionId: string;
  stageId: string;
  ecaId?: string;
  layerVerdicts: MpeDomainVerdict[];
}): Promise<MpeDomainVerdict> {
  const scores = input.layerVerdicts.map((v) => v.score);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const mastered = input.layerVerdicts.every((v) => v.mastered) && avg >= 0.7;
  const verdict: MpeDomainVerdict = {
    layer: 'overall',
    mastered,
    score: avg,
    notes: mastered
      ? 'Dominio provisional alcanzado en las cuatro capas'
      : 'Pendiente recuperación en una o más capas',
    recoveryScheduledAt: mastered ? undefined : Date.now() + 1000 * 60 * 60 * 24 * 2,
  };

  await appendOccEvent({
    sessionId: input.sessionId,
    stageId: input.stageId,
    ecaId: input.ecaId,
    type: 'domain_verdict',
    phase: 'evaluating',
    payload: { ...verdict },
  });

  return verdict;
}
