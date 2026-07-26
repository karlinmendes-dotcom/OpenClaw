/**
 * Per-speech managed-TTS helpers for the timeline editor.
 *
 * Audio is keyed and produced exactly like the generation pipeline: the cache
 * key is `tts_s<sceneOrder>_<actionId>` (see use-scene-generator /
 * classroom-media-generation) and synthesis delegates to `generateAndStoreTTS`,
 * so the request/store contract and key scheme stay single-sourced.
 */
import { db } from '@/lib/utils/database';
import { generateAndStoreTTS } from '@/lib/hooks/use-scene-generator';
import type { Scene } from '@/lib/types/stage';
import type { SpeechAction } from '@/lib/types/action';
import {
  applyTtsGenerationPlan,
  resolveTtsGenerationPlan,
} from '@/lib/audio/tts-readiness';
import { createLogger } from '@/lib/logger';

const log = createLogger('SpeechTTS');

/** Canonical audio cache key — matches the generation pipeline. */
export function speechAudioId(sceneOrder: number, actionId: string): string {
  return `tts_s${sceneOrder}_${actionId}`;
}

/**
 * The audio key for a speech action: its stamped `audioId` (set by the pipeline
 * or a prior regen) if present, else the canonical derived key. Single source
 * of truth for "what blob belongs to this speech line".
 */
export function resolveSpeechAudioId(
  sceneOrder: number,
  action: { id?: string; audioId?: string },
): string {
  return action.audioId || speechAudioId(sceneOrder, action.id ?? '');
}

/** Managed (server) TTS is on — browser-native TTS has no cached file to manage. */
export function isManagedTtsActive(): boolean {
  return resolveTtsGenerationPlan().ready;
}

/** True if an audio blob is cached under this exact audioId. */
export async function audioExists(audioId: string): Promise<boolean> {
  return !!(await db.audioFiles.get(audioId));
}

/** Existence for many audioIds in one IndexedDB round-trip. */
export async function audioExistsBulk(audioIds: string[]): Promise<Set<string>> {
  if (audioIds.length === 0) return new Set();
  const recs = await db.audioFiles.bulkGet(audioIds);
  const have = new Set<string>();
  recs.forEach((r, i) => {
    if (r) have.add(audioIds[i]);
  });
  return have;
}

/** Object URL for the audio cached under this exact audioId (caller revokes). */
export async function audioObjectUrl(audioId: string): Promise<string | null> {
  const rec = await db.audioFiles.get(audioId);
  return rec ? URL.createObjectURL(rec.blob) : null;
}

/**
 * Discard the cached audio for a speech line (both its stamped audioId, if any,
 * and the canonical derived key). Called when the user edits a line's text: the
 * cache key is derived from sceneOrder+actionId (not the text), so without this
 * the stale blob would keep replaying for the new wording. After this the line
 * reads as "not voiced" and must be regenerated.
 */
export async function discardSpeechAudio(
  sceneOrder: number,
  action: { id?: string; audioId?: string },
): Promise<void> {
  if (!action.id) return;
  const ids = new Set([speechAudioId(sceneOrder, action.id)]);
  if (action.audioId) ids.add(action.audioId);
  await db.audioFiles.bulkDelete([...ids]);
}

/**
 * (Re)generate TTS for one speech line and cache it under the canonical key.
 * Returns the audioId on success, or null when TTS isn't applicable. Throws if
 * synthesis fails. Delegates to the pipeline's `generateAndStoreTTS`.
 */
export async function regenerateSpeechAudio(
  sceneOrder: number,
  action: { id?: string; text?: string },
  language?: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const plan = resolveTtsGenerationPlan();
  if (!plan.ready) return null;
  applyTtsGenerationPlan(plan);
  const text = action.text?.trim();
  if (!text || !action.id) return null;
  const audioId = speechAudioId(sceneOrder, action.id);
  await generateAndStoreTTS(audioId, text, language, signal);
  return audioId;
}

/**
 * Ensure every speech line in a scene has a stored TTS blob in IndexedDB.
 * Mutates `scene.actions` audioId fields. Returns how many clips were generated.
 */
export async function ensureSceneSpeechAudio(
  scene: Scene,
  language?: string,
  signal?: AbortSignal,
): Promise<{ generated: number; skipped: number; failed: number; skipReason?: string }> {
  const plan = resolveTtsGenerationPlan();
  if (!plan.ready) {
    log.warn(`Skipping TTS for scene "${scene.id}": ${plan.reason}`);
    return { generated: 0, skipped: 0, failed: 0, skipReason: plan.reason };
  }
  applyTtsGenerationPlan(plan);

  const speechActions = (scene.actions || []).filter(
    (a): a is SpeechAction => a.type === 'speech' && !!a.text?.trim(),
  );
  if (speechActions.length === 0) {
    return { generated: 0, skipped: 0, failed: 0 };
  }

  for (const action of speechActions) {
    action.audioId = resolveSpeechAudioId(scene.order, action);
  }
  const ids = speechActions.map((a) => a.audioId!);
  const existing = await audioExistsBulk(ids);

  let generated = 0;
  let skipped = 0;
  let failed = 0;

  for (const action of speechActions) {
    const audioId = action.audioId!;
    if (existing.has(audioId)) {
      skipped += 1;
      continue;
    }
    try {
      await generateAndStoreTTS(audioId, action.text, language, signal);
      generated += 1;
    } catch (error) {
      failed += 1;
      log.warn(`TTS failed for ${audioId}:`, error);
    }
  }

  if (generated > 0 || failed > 0) {
    log.info(
      `Scene "${scene.id}" TTS: generated=${generated}, cached=${skipped}, failed=${failed}, provider=${plan.providerId}`,
    );
  }

  return { generated, skipped, failed };
}

/**
 * Backfill missing TTS blobs for an entire classroom (in-memory scenes).
 */
export async function ensureClassroomSpeechAudio(
  scenes: Scene[],
  language?: string,
  signal?: AbortSignal,
): Promise<{ generated: number; failed: number; skipReason?: string }> {
  const plan = resolveTtsGenerationPlan();
  if (!plan.ready) {
    log.warn(`Classroom TTS backfill skipped: ${plan.reason}`);
    return { generated: 0, failed: 0, skipReason: plan.reason };
  }

  let generated = 0;
  let failed = 0;
  for (const scene of scenes) {
    const result = await ensureSceneSpeechAudio(scene, language, signal);
    generated += result.generated;
    failed += result.failed;
    if (result.skipReason) return { generated, failed, skipReason: result.skipReason };
  }
  return { generated, failed };
}
