/**
 * OCC — Observability / Continuity Chronicle event log for Cerebro MPE.
 */

import type { MpeLayer, MpePhase } from '@/lib/mpe/types';

export type OccEventType =
  | 'phase_activated'
  | 'profile_gap'
  | 'evidence_retrieved'
  | 'hitl_pause'
  | 'hitl_resolved'
  | 'concept_curated'
  | 'eca_designed'
  | 'layer_completed'
  | 'domain_verdict'
  | 'transfer_signal'
  | 'error';

export interface OccEventBase {
  id: string;
  sessionId: string;
  ecaId?: string;
  stageId?: string;
  type: OccEventType;
  phase?: MpePhase;
  layer?: MpeLayer;
  timestamp: number;
  payload: Record<string, unknown>;
}

export type OccEvent = OccEventBase;
