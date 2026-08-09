/**
 * Feature flags. Public flags come from `NEXT_PUBLIC_*` env vars, which
 * Next.js inlines at build time so they are safe to read from client
 * components. Server-only flags must not use the `NEXT_PUBLIC_` prefix.
 *
 * Truthy values: `'true'` or `'1'`. Anything else (including unset) is
 * treated as disabled.
 */

import type { SceneOutline } from '@/lib/types/generation';

function readBoolean(envValue: string | undefined): boolean {
  return envValue === 'true' || envValue === '1';
}

/**
 * How many scenes get full content / actions / TTS / media in demo mode.
 * Remaining outline titles stay visible but locked (not generated).
 */
export const DEMO_FULL_SCENE_COUNT = 2;

/**
 * Demo subdomain / prospect mode. Primary activation is env
 * (`NEXT_PUBLIC_DEMO_MODE` or server `DEMO_MODE`). As a convenience, a
 * hostname containing `demo` also activates on the client when env is unset.
 * Default OFF — production is unaffected.
 */
export function isDemoMode(): boolean {
  if (readBoolean(process.env.NEXT_PUBLIC_DEMO_MODE) || readBoolean(process.env.DEMO_MODE)) {
    return true;
  }
  if (typeof window !== 'undefined') {
    return window.location.hostname.toLowerCase().includes('demo');
  }
  return false;
}

/** Sorted outline slice that may receive full scene generation in demo. */
export function getDemoUnlockedOutlines(outlines: SceneOutline[]): SceneOutline[] {
  return [...outlines].sort((a, b) => a.order - b.order).slice(0, DEMO_FULL_SCENE_COUNT);
}

/** Outline titles kept visible but never fully generated in demo mode. */
export function getDemoLockedOutlines(
  outlines: SceneOutline[],
  completedOrders?: ReadonlySet<number>,
): SceneOutline[] {
  if (!isDemoMode()) return [];
  const unlockedOrders = new Set(getDemoUnlockedOutlines(outlines).map((o) => o.order));
  return [...outlines]
    .sort((a, b) => a.order - b.order)
    .filter((o) => !unlockedOrders.has(o.order))
    .filter((o) => !completedOrders || !completedOrders.has(o.order));
}

/** True when this outline is beyond the demo full-scene budget. */
export function isDemoLockedOutline(outline: SceneOutline, allOutlines: SceneOutline[]): boolean {
  if (!isDemoMode()) return false;
  const unlockedOrders = new Set(getDemoUnlockedOutlines(allOutlines).map((o) => o.order));
  return !unlockedOrders.has(outline.order);
}

/**
 * MAIC Editor (Pro mode) gate. Default OFF — gates only the Pro toggle
 * affordance in `Header`. The `StageMode` type union is unaffected so
 * existing code paths typecheck identically with the flag in either
 * state.
 */
export function isMaicEditorEnabled(): boolean {
  return readBoolean(process.env.NEXT_PUBLIC_MAIC_EDITOR_ENABLED);
}

/**
 * Server-authoritative gate for the vocational task-engine generation path.
 * Default OFF. When disabled, requests that include taskEngineMode must
 * silently fall back to the ordinary standard / interactive generation paths.
 */
export function isVocationalTaskEngineEnabled(): boolean {
  return readBoolean(process.env.OPENMAIC_ENABLE_VOCATIONAL);
}

export function resolveVocationalActive(
  requirements?: { taskEngineMode?: boolean } | null,
): boolean {
  return Boolean(requirements?.taskEngineMode) && isVocationalTaskEngineEnabled();
}

/**
 * Optional client-only affordance for exposing the experimental vocational
 * test toggle. This is not a security or routing gate.
 */
export function shouldShowVocationalTestUi(): boolean {
  return readBoolean(process.env.NEXT_PUBLIC_SHOW_VOCATIONAL_TEST_UI);
}
