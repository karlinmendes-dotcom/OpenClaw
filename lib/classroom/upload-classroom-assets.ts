'use client';

import type { ClassroomPublishAsset } from '@/lib/export/prepare-classroom-publish';
import { createLogger } from '@/lib/logger';

const log = createLogger('UploadClassroomAssets');

/** Keep each request well under Vercel’s ~4.5MB body limit. */
const MAX_BATCH_BASE64_CHARS = 2_800_000;

async function postAssetBatch(
  classroomId: string,
  assets: ClassroomPublishAsset[],
): Promise<{ uploaded: number; errors: string[] }> {
  const res = await fetch('/api/admin/classroom-assets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ classroomId, assets }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.error || `Asset upload failed (${res.status})`);
  }
  return {
    uploaded: typeof data.uploaded === 'number' ? data.uploaded : 0,
    errors: Array.isArray(data.errors) ? data.errors : [],
  };
}

/**
 * Upload classroom media/audio assets in small batches so publish never hits
 * HTTP 413 on Vercel. Returns total uploaded count.
 */
export async function uploadClassroomAssetsInChunks(
  classroomId: string,
  assets: ClassroomPublishAsset[],
  options?: { onProgress?: (done: number, total: number) => void },
): Promise<{ uploaded: number; errors: string[] }> {
  if (!assets.length) return { uploaded: 0, errors: [] };

  let uploaded = 0;
  const errors: string[] = [];
  let batch: ClassroomPublishAsset[] = [];
  let batchChars = 0;
  let completed = 0;

  const flush = async () => {
    if (!batch.length) return;
    const result = await postAssetBatch(classroomId, batch);
    uploaded += result.uploaded;
    errors.push(...result.errors);
    completed += batch.length;
    options?.onProgress?.(completed, assets.length);
    batch = [];
    batchChars = 0;
  };

  for (const asset of assets) {
    const size = asset.base64?.length || 0;
    // Oversized single asset: still try alone (server may reject with a clear error).
    if (batch.length > 0 && batchChars + size > MAX_BATCH_BASE64_CHARS) {
      await flush();
    }
    batch.push(asset);
    batchChars += size;
    if (batch.length >= 4 || batchChars >= MAX_BATCH_BASE64_CHARS) {
      await flush();
    }
  }
  await flush();

  if (errors.length) {
    log.warn(`Asset upload finished with ${errors.length} errors:`, errors.slice(0, 5));
  }
  log.info(`Uploaded ${uploaded}/${assets.length} assets for classroom ${classroomId}`);
  return { uploaded, errors };
}
