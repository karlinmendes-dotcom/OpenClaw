'use client';

import { prepareClassroomPublishPayload } from '@/lib/export/prepare-classroom-publish';
import { uploadClassroomAssetsInChunks } from '@/lib/classroom/upload-classroom-assets';
import type { Scene, Stage } from '@/lib/types/stage';
import { createLogger } from '@/lib/logger';

const log = createLogger('PersistClassroom');

/**
 * Upload the current classroom (stage + scenes + IndexedDB media/audio)
 * to Firebase Storage. Assets are chunked first to avoid HTTP 413 on Vercel;
 * the final POST only carries stage/scenes JSON with rewritten media URLs.
 */
export async function persistClassroomPackage(stage: Stage, scenes: Scene[]): Promise<boolean> {
  try {
    const payload = await prepareClassroomPublishPayload(stage.id, stage, scenes);
    if (payload.assets.length) {
      await uploadClassroomAssetsInChunks(stage.id, payload.assets);
    }

    const res = await fetch('/api/classroom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        stage: payload.stage,
        scenes: payload.scenes,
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
