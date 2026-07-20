import { describe, expect, it } from 'vitest';
import { buildTransferReportFromEvents } from '@/lib/mpe/agents/auditor';
import type { OccEvent } from '@/lib/mpe/occ/types';

describe('buildTransferReportFromEvents', () => {
  it('marks pilotReady when four layers completed and a verdict exists', () => {
    const events: OccEvent[] = [
      {
        id: '1',
        sessionId: 's1',
        type: 'layer_completed',
        timestamp: 1,
        payload: { layer: 'panoramica' },
      },
      {
        id: '2',
        sessionId: 's1',
        type: 'layer_completed',
        timestamp: 2,
        payload: { layer: 'conceptual' },
      },
      {
        id: '3',
        sessionId: 's1',
        type: 'layer_completed',
        timestamp: 3,
        payload: { layer: 'focal' },
      },
      {
        id: '4',
        sessionId: 's1',
        type: 'layer_completed',
        timestamp: 4,
        payload: { layer: 'integrativa' },
      },
      {
        id: '5',
        sessionId: 's1',
        type: 'domain_verdict',
        timestamp: 5,
        payload: { mastered: true },
      },
    ];

    const report = buildTransferReportFromEvents({ ecaId: 'eca_1', events });
    expect(report.pilotReady).toBe(true);
    expect(report.impactCorrelates.length).toBeGreaterThan(0);
  });
});
