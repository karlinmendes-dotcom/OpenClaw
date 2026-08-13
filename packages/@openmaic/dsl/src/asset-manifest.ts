/**
 * Asset manifest — the standardized answer to "which assets does this document
 * reference?".
 *
 * Every export path (offline ZIP, PPTX, video render) used to re-derive that
 * set on its own, and the ZIP even derived it from a full scan of the local
 * media tables, which swept unreferenced rows into the archive. The manifest is
 * the single enumeration they all share: the set of references a document
 * *touches*, classified by role, with optional per-asset metadata layered on by
 * the caller.
 *
 * An entry's `ref` is the reference exactly as the document holds it -- an
 * allocated asset id, a legacy placeholder, or a concrete URL. The enumeration
 * is deliberately not a content hash and not a resolution result: it is the
 * id-based reference set, so two exports of an unchanged document produce the
 * same manifest, and a reference whose bytes live nowhere still appears (it is
 * referenced; whether bytes resolve is a separate question each export answers
 * through its own resolver).
 *
 * Pure: no IO, no DOM, no storage imports. Metadata arrives through the
 * injected lookup so the enumeration itself stays testable over plain
 * documents.
 */
import type { Action } from './action.js';
import type { Slide } from './slides.js';
import { isSlideContent, type Scene, type SceneType, type Stage } from './stage.js';

/** The role a referenced asset plays in the document. */
export type AssetKind = 'image' | 'video' | 'audio' | 'poster' | 'background';

/**
 * Provenance and byte metadata an export can attach to a manifest entry.
 *
 * Every field is optional: the enumeration is over the document, and a
 * referenced asset may have no stored record to read metadata from (bytes
 * pending, pruned, or never written locally). `durationSeconds` is seconds to
 * match the TTS-time duration the audio records already store.
 */
export interface AssetManifestMetadata {
  /** Size of the stored bytes, when known. */
  readonly byteSize?: number;
  /** MIME type of the stored bytes, e.g. `image/png`. */
  readonly mimeType?: string;
  /** Playback duration in seconds, for audio/video assets that recorded one. */
  readonly durationSeconds?: number;
  /** Voice the narration was synthesized with, for speech audio. */
  readonly voice?: string;
  /** Generation prompt the asset was produced from, for generated media. */
  readonly prompt?: string;
}

/**
 * One manifest entry: a reference the document touches, the role it plays
 * there, and whatever metadata the caller could supply for it.
 */
export interface AssetManifestEntry extends AssetManifestMetadata {
  /** The reference exactly as the document holds it. */
  readonly ref: string;
  readonly kind: AssetKind;
}

export interface AssetManifest {
  /**
   * One entry per distinct reference, in document order (stage whiteboard,
   * then each scene's canvas, whiteboards and speech actions, then the
   * stage's video-manifest keys). A reference that recurs keeps the kind of
   * its first occurrence.
   */
  readonly entries: readonly AssetManifestEntry[];
  /**
   * Logical owners per reference. An owner is the element, background, or
   * speech action holding the reference, so a video element repeating one ref
   * in both `src` and `mediaRef` counts once while its poster counts
   * separately -- the same accounting duplication-safe byte replacement uses.
   */
  readonly referenceCounts: ReadonlyMap<string, number>;
}

/** The document slice the enumeration reads: a stage plus its scenes. */
export interface AssetManifestDocument {
  readonly stage: Pick<Stage, 'whiteboard' | 'videoManifest'>;
  readonly scenes: readonly Scene<Action, { type: SceneType }>[];
}

export interface EnumerateAssetManifestOptions {
  /**
   * Supply per-asset metadata. Called once per distinct reference with the
   * reference and its manifest kind; return `undefined` when nothing is
   * known. Only defined values are copied onto the entry.
   */
  readonly metadata?: (ref: string, kind: AssetKind) => AssetManifestMetadata | undefined;
}

type SlideMediaSlotKind =
  | 'background-image'
  | 'image-src'
  | 'video-src'
  | 'video-media-ref'
  | 'video-poster'
  | 'audio-src';

interface SlideMediaSlot {
  readonly kind: SlideMediaSlotKind;
  /** The owning element; absent for the slide background. */
  readonly elementId?: string;
  readonly elementIndex?: number;
  readonly ref: string;
}

/**
 * Yield the non-empty media references of one slide with their roles. Read-
 * only mirror of the app's mutable slot walker (`slideMediaReferenceSlots`),
 * kept local so this package stays free of app imports. Optional video slots
 * contribute nothing when empty, matching the walker's read result.
 */
function* slideMediaSlots(
  slide: Pick<Slide, 'background' | 'elements'>,
): Generator<SlideMediaSlot> {
  const background = slide.background?.type === 'image' ? slide.background.image : undefined;
  if (background?.src) {
    yield { kind: 'background-image', ref: background.src };
  }

  for (let elementIndex = 0; elementIndex < slide.elements.length; elementIndex += 1) {
    const element = slide.elements[elementIndex];
    const elementId = element.id || undefined;
    if (element.type === 'image') {
      if (element.src) yield { kind: 'image-src', elementId, elementIndex, ref: element.src };
      continue;
    }
    if (element.type === 'audio') {
      // Slide audio elements carry their own src; a manifest that skips them
      // cannot archive their bytes.
      if (element.src) yield { kind: 'audio-src', elementId, elementIndex, ref: element.src };
      continue;
    }
    if (element.type !== 'video') continue;
    if (element.src) yield { kind: 'video-src', elementId, elementIndex, ref: element.src };
    if (element.mediaRef) {
      yield { kind: 'video-media-ref', elementId, elementIndex, ref: element.mediaRef };
    }
    if (element.poster) {
      yield { kind: 'video-poster', elementId, elementIndex, ref: element.poster };
    }
  }
}

function manifestKind(slotKind: SlideMediaSlotKind): AssetKind {
  switch (slotKind) {
    case 'background-image':
      return 'background';
    case 'image-src':
      return 'image';
    case 'video-src':
    case 'video-media-ref':
      return 'video';
    case 'video-poster':
      return 'poster';
    case 'audio-src':
      return 'audio';
  }
}

/**
 * Enumerate the asset manifest of one document.
 *
 * The traversal order is the document's own: stage whiteboard slides first,
 * then scenes in order (canvas, whiteboards, speech actions), then the stage's
 * video-manifest keys. That order is what makes `entries` deterministic for a
 * fixed document, which the serialized views built on top (the ZIP
 * `mediaIndex`) rely on.
 */
export function enumerateAssetManifest(
  document: AssetManifestDocument,
  options: EnumerateAssetManifestOptions = {},
): AssetManifest {
  const kindByRef = new Map<string, AssetKind>();
  const ownerKeysByRef = new Map<string, Set<string>>();

  const record = (ref: string, kind: AssetKind, ownerKey: string) => {
    if (!kindByRef.has(ref)) kindByRef.set(ref, kind);
    let owners = ownerKeysByRef.get(ref);
    if (!owners) {
      owners = new Set<string>();
      ownerKeysByRef.set(ref, owners);
    }
    owners.add(ownerKey);
  };

  const visitSlide = (
    slide: Pick<Slide, 'background' | 'elements'>,
    scope: 'scene' | 'stage-whiteboard' | 'scene-whiteboard',
    scopeId: string,
  ) => {
    for (const slot of slideMediaSlots(slide)) {
      const ownerKey = slot.elementId
        ? `${scope}:${scopeId}:${slot.elementId}`
        : slot.elementIndex !== undefined
          ? `${scope}:${scopeId}:${slot.elementIndex}`
          : `${scope}:${scopeId}:background`;
      record(
        slot.ref,
        manifestKind(slot.kind),
        slot.kind === 'video-poster' ? `${ownerKey}:poster` : ownerKey,
      );
    }
  };

  const stage = document.stage;
  for (let index = 0; index < (stage.whiteboard ?? []).length; index += 1) {
    const slide = stage.whiteboard![index];
    visitSlide(slide, 'stage-whiteboard', slide.id || String(index));
  }

  for (const scene of document.scenes) {
    if (isSlideContent(scene.content)) {
      visitSlide(scene.content.canvas, 'scene', scene.id);
    }
    for (let index = 0; index < (scene.whiteboards ?? []).length; index += 1) {
      const slide = scene.whiteboards![index];
      visitSlide(slide, 'scene-whiteboard', `${scene.id}:${slide.id || index}`);
    }
    for (let index = 0; index < (scene.actions ?? []).length; index += 1) {
      const action = scene.actions![index];
      if (action.type !== 'speech' || !action.audioId) continue;
      record(action.audioId, 'audio', `speech:${scene.id}:${action.id || index}`);
    }
  }

  // The video manifest names generated stage-level videos by the mediaRef a
  // PPTVideoElement would carry; each key is a referenced video asset.
  for (const ref of Object.keys(stage.videoManifest ?? {})) {
    record(ref, 'video', `video-manifest:${ref}`);
  }

  const entries: AssetManifestEntry[] = [];
  for (const [ref, kind] of kindByRef) {
    const metadata = options.metadata?.(ref, kind);
    entries.push({
      ref,
      kind,
      ...(metadata?.byteSize !== undefined ? { byteSize: metadata.byteSize } : {}),
      ...(metadata?.mimeType !== undefined ? { mimeType: metadata.mimeType } : {}),
      ...(metadata?.durationSeconds !== undefined
        ? { durationSeconds: metadata.durationSeconds }
        : {}),
      ...(metadata?.voice !== undefined ? { voice: metadata.voice } : {}),
      ...(metadata?.prompt !== undefined ? { prompt: metadata.prompt } : {}),
    });
  }

  const referenceCounts = new Map(
    [...ownerKeysByRef].map(([ref, owners]) => [ref, owners.size] as const),
  );

  return { entries, referenceCounts };
}
