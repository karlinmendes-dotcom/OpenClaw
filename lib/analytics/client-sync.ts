'use client';

/**
 * Debounced client → Firestore analytics sync for OCC / quiz / progress.
 */

let timer: ReturnType<typeof setTimeout> | null = null;
let queue: {
  pathId?: string;
  classroomId?: string;
  events: unknown[];
  quiz?: { attempted: number; correct: number; averageScore: number };
  progress?: {
    progress?: number;
    timeSpentMs?: number;
    scenesCompleted?: number;
    scenesTotal?: number;
    status?: 'not_started' | 'in_progress' | 'completed';
  };
} = { events: [] };

export function enqueueAnalyticsSync(partial: {
  pathId?: string;
  classroomId?: string;
  events?: unknown[];
  quiz?: { attempted: number; correct: number; averageScore: number };
  progress?: {
    progress?: number;
    timeSpentMs?: number;
    scenesCompleted?: number;
    scenesTotal?: number;
    status?: 'not_started' | 'in_progress' | 'completed';
  };
}) {
  if (partial.pathId) queue.pathId = partial.pathId;
  if (partial.classroomId) queue.classroomId = partial.classroomId;
  if (partial.events?.length) queue.events.push(...partial.events);
  if (partial.quiz) queue.quiz = partial.quiz;
  if (partial.progress) queue.progress = { ...queue.progress, ...partial.progress };

  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    void flushAnalyticsSync();
  }, 1200);
}

export async function flushAnalyticsSync(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const payload = queue;
  queue = { events: [], pathId: payload.pathId, classroomId: payload.classroomId };
  if (!payload.pathId && !payload.classroomId) return;
  if (!payload.events.length && !payload.quiz && !payload.progress) return;

  try {
    await fetch('/api/analytics/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin',
    });
  } catch {
    // Non-blocking — classroom playback must not fail on analytics.
  }
}
