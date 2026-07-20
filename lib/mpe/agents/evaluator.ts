/**
 * MPE Evaluator + Seguimiento (Agent 7) — minimal layer verdict + OCC write.
 */

import type { MpeDomainVerdict, MpeLayer } from '@/lib/mpe/types';
import { appendOccEvent } from '@/lib/mpe/occ';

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
