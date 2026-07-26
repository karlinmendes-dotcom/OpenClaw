import type {
  CriterionScore,
  LearningPathRecord,
  OccEventRecord,
  ScorecardRecord,
} from '@/lib/firebase/types';

export interface QuizSyncSummary {
  attempted: number;
  correct: number;
  averageScore: number;
}

export interface ProgressSyncPayload {
  progress?: number;
  timeSpentMs?: number;
  scenesCompleted?: number;
  scenesTotal?: number;
  status?: ScorecardRecord['status'];
}

/**
 * Rule-based scorecard agent: rolls OCC + quiz + path transferCriteria into
 * a ScorecardRecord. Idempotent given the same inputs.
 */
export function computeScorecard(args: {
  uid: string;
  clientId: string;
  pathId: string;
  groupIds: string[];
  path?: LearningPathRecord | null;
  events: OccEventRecord[];
  quiz?: QuizSyncSummary | null;
  progress?: ProgressSyncPayload | null;
  previous?: ScorecardRecord | null;
}): ScorecardRecord {
  const now = Date.now();
  const criteriaNames =
    args.path?.transferCriteria?.length
      ? args.path.transferCriteria
      : ['Participación', 'Comprensión', 'Transferencia'];

  const transferSignals = args.events.filter((e) => {
    const type = String(e.payload?.type || '');
    return type === 'transfer_signal' || type === 'domain_verdict' || type === 'layer_completed';
  });

  const criteria: CriterionScore[] = criteriaNames.map((criterion, index) => {
    const related = transferSignals.filter((_, i) => i % criteriaNames.length === index);
    const evidenceCount = Math.max(
      related.length,
      args.quiz ? Math.floor(args.quiz.attempted / criteriaNames.length) : 0,
    );
    let score = 0;
    if (evidenceCount > 0) {
      score = Math.min(100, 40 + evidenceCount * 15);
    }
    if (args.quiz && args.quiz.attempted > 0) {
      score = Math.round(score * 0.5 + args.quiz.averageScore * 0.5);
    }
    const last = related[related.length - 1];
    return {
      criterion,
      score: Math.max(0, Math.min(100, score)),
      evidenceCount,
      ...(last ? { lastEvidenceAt: last.createdAt } : {}),
    };
  });

  const overallScore =
    criteria.length === 0
      ? 0
      : Math.round(criteria.reduce((sum, c) => sum + c.score, 0) / criteria.length);

  let progress = args.progress?.progress;
  if (progress == null && args.progress?.scenesTotal && args.progress.scenesTotal > 0) {
    progress = Math.round(
      (100 * (args.progress.scenesCompleted || 0)) / args.progress.scenesTotal,
    );
  }
  if (progress == null) {
    progress = args.previous?.progress ?? (args.events.length > 0 ? 10 : 0);
  }
  progress = Math.max(0, Math.min(100, progress));

  const timeSpentMs =
    args.progress?.timeSpentMs ??
    args.previous?.timeSpentMs ??
    Math.min(args.events.length * 60_000, 8 * 60 * 60 * 1000);

  let status: ScorecardRecord['status'] =
    args.progress?.status || args.previous?.status || 'not_started';
  if (progress >= 100 || overallScore >= 85) status = 'completed';
  else if (progress > 0 || args.events.length > 0 || (args.quiz?.attempted ?? 0) > 0) {
    status = 'in_progress';
  }

  const insights: string[] = [];
  if (args.quiz && args.quiz.attempted > 0) {
    insights.push(
      `Quiz: ${args.quiz.correct}/${args.quiz.attempted} correctas (promedio ${Math.round(args.quiz.averageScore)}%).`,
    );
  }
  if (transferSignals.length > 0) {
    insights.push(`${transferSignals.length} señales de transferencia / dominio registradas.`);
  }
  const weak = criteria.filter((c) => c.score < 50);
  if (weak.length) {
    insights.push(`Criterios a reforzar: ${weak.map((c) => c.criterion).join(', ')}.`);
  } else if (criteria.every((c) => c.score >= 70)) {
    insights.push('Dominio sólido en los criterios de transferencia de la ruta.');
  }
  if (progress < 40 && args.events.length > 5) {
    insights.push('Alta actividad OCC con progreso de escenas aún bajo — revisar bloqueos.');
  }

  return {
    id: `${args.uid}_${args.pathId}`,
    uid: args.uid,
    clientId: args.clientId,
    pathId: args.pathId,
    groupIds: args.groupIds,
    status,
    overallScore,
    progress,
    criteria,
    occEventCount: args.events.length,
    timeSpentMs,
    insights,
    ...(args.quiz
      ? {
          quizSummary: {
            attempted: args.quiz.attempted,
            correct: args.quiz.correct,
            averageScore: args.quiz.averageScore,
          },
        }
      : args.previous?.quizSummary
        ? { quizSummary: args.previous.quizSummary }
        : {}),
    startedAt: args.previous?.startedAt ?? (args.events[0]?.createdAt || now),
    ...(status === 'completed' ? { completedAt: args.previous?.completedAt ?? now } : {}),
    updatedAt: now,
  };
}
