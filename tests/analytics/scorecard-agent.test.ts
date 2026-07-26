import { describe, expect, it } from 'vitest';
import { computeScorecard } from '@/lib/analytics/scorecard-agent';
import type { OccEventRecord } from '@/lib/firebase/types';

describe('computeScorecard', () => {
  it('aggregates quiz + OCC into criteria and insights', () => {
    const events: OccEventRecord[] = [
      {
        id: 'e1',
        uid: 'u1',
        clientId: 'c1',
        pathId: 'p1',
        groupIds: ['g1'],
        createdAt: 1000,
        payload: { type: 'transfer_signal' },
      },
      {
        id: 'e2',
        uid: 'u1',
        clientId: 'c1',
        pathId: 'p1',
        groupIds: ['g1'],
        createdAt: 2000,
        payload: { type: 'layer_completed' },
      },
    ];

    const card = computeScorecard({
      uid: 'u1',
      clientId: 'c1',
      pathId: 'p1',
      groupIds: ['g1'],
      path: {
        id: 'p1',
        title: 'Path',
        summary: 's',
        operationalProblem: '',
        evidenceRefs: [],
        transferCriteria: ['A', 'B'],
        owner: 'x',
        ownerLabel: 'x',
        requirementPrompt: 'brief',
        tags: [],
        priority: 1,
        status: 'published',
        clientId: 'c1',
        createdBy: 'u1',
        createdAt: 1,
        updatedAt: 1,
      },
      events,
      quiz: { attempted: 4, correct: 3, averageScore: 75 },
      progress: { progress: 50, scenesCompleted: 2, scenesTotal: 4, status: 'in_progress' },
    });

    expect(card.id).toBe('u1_p1');
    expect(card.occEventCount).toBe(2);
    expect(card.progress).toBe(50);
    expect(card.status).toBe('in_progress');
    expect(card.criteria).toHaveLength(2);
    expect(card.overallScore).toBeGreaterThan(0);
    expect(card.insights?.length).toBeGreaterThan(0);
    expect(card.quizSummary?.correct).toBe(3);
  });

  it('is idempotent for the same inputs', () => {
    const args = {
      uid: 'u1',
      clientId: 'c1',
      pathId: 'p1',
      groupIds: [] as string[],
      events: [] as OccEventRecord[],
      quiz: { attempted: 2, correct: 2, averageScore: 100 },
      progress: { progress: 100, status: 'completed' as const },
    };
    const a = computeScorecard(args);
    const b = computeScorecard({ ...args, previous: a });
    expect(b.overallScore).toBe(a.overallScore);
    expect(b.status).toBe('completed');
    expect(b.startedAt).toBe(a.startedAt);
  });
});
