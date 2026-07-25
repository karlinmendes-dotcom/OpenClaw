'use client';

import { collectAudioFiles, collectMediaFiles } from '@/lib/export/classroom-zip-utils';
import type { Scene, Stage } from '@/lib/types/stage';
import type { SpeechAction } from '@/lib/types/action';

export interface ClassroomPublishAsset {
  /** Relative path under the classroom package, e.g. media/foo.png or audio/bar.mp3 */
  path: string;
  contentType: string;
  /** Base64 without data: URL prefix */
  base64: string;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Collects IndexedDB media/audio for a classroom and rewrites scene URLs so
 * learners resolve assets via `/api/classroom-media/...` (Storage-backed).
 */
export async function prepareClassroomPublishPayload(
  classroomId: string,
  stage: Stage,
  scenes: Scene[],
): Promise<{ stage: Stage; scenes: Scene[]; assets: ClassroomPublishAsset[] }> {
  const media = await collectMediaFiles(classroomId);
  const audio = await collectAudioFiles(scenes);
  const assets: ClassroomPublishAsset[] = [];

  const mediaUrlByElement = new Map<string, string>();
  for (const item of media) {
    if (item.record.error) continue;
    const base64 = await blobToBase64(item.record.blob);
    assets.push({
      path: item.zipPath,
      contentType: item.record.mimeType || 'application/octet-stream',
      base64,
    });
    mediaUrlByElement.set(
      item.elementId,
      `/api/classroom-media/${classroomId}/${item.zipPath}`,
    );

    if (item.record.poster) {
      const posterPath = `media/${item.elementId}.poster.jpg`;
      assets.push({
        path: posterPath,
        contentType: 'image/jpeg',
        base64: await blobToBase64(item.record.poster),
      });
    }
  }

  const AUDIO_MIME: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    aac: 'audio/aac',
    webm: 'audio/webm',
  };
  const audioUrlById = new Map<string, string>();
  for (const item of audio) {
    const base64 = await blobToBase64(item.record.blob);
    const format = item.record.format || 'mp3';
    assets.push({
      path: item.zipPath,
      contentType: item.record.blob.type || AUDIO_MIME[format] || 'audio/mpeg',
      base64,
    });
    audioUrlById.set(item.record.id, `/api/classroom-media/${classroomId}/${item.zipPath}`);
  }

  const nextScenes: Scene[] = scenes.map((scene) => {
    const cloned = structuredClone(scene);

    if (cloned.type === 'slide' && cloned.content?.type === 'slide') {
      const elements = cloned.content.canvas?.elements;
      if (Array.isArray(elements)) {
        for (const el of elements) {
          const record = el as {
            type?: string;
            id?: string;
            src?: string;
            mediaRef?: string;
            poster?: string;
          };
          if (el.type !== 'image' && el.type !== 'video') continue;
          const key =
            (typeof record.mediaRef === 'string' && record.mediaRef) ||
            (typeof record.src === 'string' &&
            !record.src.startsWith('http') &&
            !record.src.startsWith('/api/')
              ? record.src
              : undefined) ||
            record.id;
          const url = key ? mediaUrlByElement.get(key) : undefined;
          if (url) {
            record.src = url;
            if (el.type === 'video' && mediaUrlByElement.has(key!)) {
              const posterAsset = assets.find((a) => a.path === `media/${key}.poster.jpg`);
              if (posterAsset) {
                record.poster = `/api/classroom-media/${classroomId}/media/${key}.poster.jpg`;
              }
            }
          }
        }
      }
    }

    if (cloned.actions?.length) {
      for (const action of cloned.actions) {
        if (action.type !== 'speech') continue;
        const speech = action as SpeechAction;
        if (speech.audioId && audioUrlById.has(speech.audioId)) {
          speech.audioUrl = audioUrlById.get(speech.audioId);
        }
      }
    }

    return cloned;
  });

  return {
    stage: { ...stage, id: classroomId },
    scenes: nextScenes,
    assets,
  };
}
