'use client';

import { prepareClassroomPublishPayload } from '@/lib/export/prepare-classroom-publish';
import type { Scene, Stage } from '@/lib/types/stage';
import { createLogger } from '@/lib/logger';

const log = createLogger('PersistClassroom');

/**
 * Upload the current classroom (stage + scenes + IndexedDB media/audio)
 * to Firebase Storage via POST /api/classroom so later loads stop 404-ing
 * and speech audioUrl can resolve from /api/classroom-media.
 */
export async function persistClassroomPackage(stage: Stage, scenes: Scene[]): Promise<boolean> {
  try {
    const payload = await prepareClassroomPublishPayload(stage.id, stage, scenes);
    const res = await fetch('/api/classroom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        stage: payload.stage,
        scenes: payload.scenes,
        assets: payload.assets,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      log.warn('Failed to persist classroom package:', data.error || res.status);
      return false;
    }
    log.info(`Persisted classroom package: ${stage.id} (${payload.assets.length} assets)`);
    return true;
  } catch (error) {
    log.warn('persistClassroomPackage error:', error);
    return false;
  }
}
