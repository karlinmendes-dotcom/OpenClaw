/** Playback header height (px) — denser Multiversica chrome */
export const PLAYBACK_HEADER_HEIGHT = 64;

/**
 * All playback scenes use floating speech overlay + floating toolbar
 * (same chrome as interactive). Compact strip height kept for reference
 * / tests that still mention the old hybrid layout.
 */
export const PLAYBACK_COMPACT_STRIP_HEIGHT = 0;

/**
 * Always true — Multiversica playback chrome is overlay-first for every
 * scene type (slide, interactive, quiz, pbl).
 */
export function isFocusStageSceneType(
  _type?: string | null,
): boolean {
  return true;
}
