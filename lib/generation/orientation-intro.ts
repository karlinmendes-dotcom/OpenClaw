/**
 * Deterministic orientation / “scene 00” cover slide for learning paths.
 * Prepended so content scenes are labeled 01+ in the UI (intro shows as 00).
 */

import { nanoid } from 'nanoid';
import type { SceneOutline } from '@/lib/types/generation';

export interface OrientationIntroInput {
  title: string;
  operationalProblem?: string;
  comprehensionCriteria?: string[];
  applicationCriteria?: string[];
  layerLabels?: string[];
  estimatedDurationSeconds?: number;
}

/** True only for a real orientation cover — not a pedagogical “Introduction” beat. */
export function isOrientationIntroOutline(outline: {
  id?: string;
  role?: string;
}): boolean {
  return outline.role === 'intro' || outline.id === 'scene_00_intro';
}

/**
 * Display label for sidebar / rails: intro → "00", then "01", "02", …
 * Without an intro cover, numbering still starts at "01".
 */
export function sceneDisplayIndex(
  outlineOrScene: { id?: string; role?: string; outlineId?: string } | null | undefined,
  arrayIndex: number,
  options?: {
    outlines?: Array<{ id: string; role?: string }>;
    leadingIsIntro?: boolean;
  },
): string {
  const role = outlineOrScene && 'role' in outlineOrScene ? outlineOrScene.role : undefined;
  const id =
    outlineOrScene && 'id' in outlineOrScene && typeof outlineOrScene.id === 'string'
      ? outlineOrScene.id
      : outlineOrScene && 'outlineId' in outlineOrScene
        ? outlineOrScene.outlineId
        : undefined;

  if (role === 'intro' || id === 'scene_00_intro') {
    return '00';
  }

  if (options?.outlines?.length) {
    const match = options.outlines.find((o) => o.id === id);
    if (match && isOrientationIntroOutline(match)) return '00';
  }

  const leadingIsIntro =
    options?.leadingIsIntro ??
    (options?.outlines?.[0] ? isOrientationIntroOutline(options.outlines[0]) : false);

  const n = leadingIsIntro ? arrayIndex : arrayIndex + 1;
  return String(Math.max(1, n)).padStart(2, '0');
}

export function buildOrientationIntroOutline(input: OrientationIntroInput): SceneOutline {
  const title = input.title.trim() || 'Ruta de aprendizaje';
  const keyPoints: string[] = [];
  if (input.operationalProblem?.trim()) {
    keyPoints.push(`Qué vas a resolver: ${input.operationalProblem.trim()}`);
  }
  for (const c of input.comprehensionCriteria?.slice(0, 2) ?? []) {
    if (c.trim()) keyPoints.push(`Comprenderás: ${c.trim()}`);
  }
  for (const c of input.applicationCriteria?.slice(0, 2) ?? []) {
    if (c.trim()) keyPoints.push(`Aplicarás: ${c.trim()}`);
  }
  if (input.layerLabels?.length) {
    keyPoints.push(`Recorrido: ${input.layerLabels.join(' → ')}`);
  }
  if (input.estimatedDurationSeconds && input.estimatedDurationSeconds > 0) {
    const mins = Math.max(1, Math.round(input.estimatedDurationSeconds / 60));
    keyPoints.push(`Duración estimada: ~${mins} min`);
  }
  if (keyPoints.length === 0) {
    keyPoints.push(
      'Esta portada orienta el recorrido de la ruta',
      'Revisa el objetivo antes de continuar',
      'Avanza cuando estés listo para la primera experiencia',
    );
  }

  return {
    id: 'scene_00_intro',
    type: 'slide',
    role: 'intro',
    title,
    description:
      'Portada de orientación: presenta el título de la ruta, el problema a resolver y qué logrará el estudiante.',
    keyPoints: keyPoints.slice(0, 6),
    teachingObjective: 'Ubicar al estudiante en el propósito y recorrido de la ruta',
    estimatedDuration: 60,
    order: 1,
    mpeLayer: 'panoramica',
    mpeTransferJustification: 'Sin orientación inicial, el aprendizaje queda descontextualizado',
  };
}

/**
 * Ensures outlines start with a real orientation intro cover.
 * Title-only matches like "Introduction" are NOT promoted — a dedicated cover is prepended.
 */
export function ensureOrientationIntro(
  outlines: SceneOutline[],
  input: OrientationIntroInput,
): SceneOutline[] {
  if (!outlines.length) {
    return [buildOrientationIntroOutline(input)];
  }

  const existingIdx = outlines.findIndex(isOrientationIntroOutline);
  let next: SceneOutline[];

  if (existingIdx === 0) {
    next = outlines.map((o, i) =>
      i === 0
        ? {
            ...o,
            role: 'intro' as const,
            id: o.id === 'scene_00_intro' ? o.id : 'scene_00_intro',
          }
        : { ...o, role: o.role === 'intro' ? 'content' : o.role },
    );
  } else if (existingIdx > 0) {
    const intro = {
      ...outlines[existingIdx],
      role: 'intro' as const,
      id: 'scene_00_intro',
    };
    next = [
      intro,
      ...outlines
        .filter((_, i) => i !== existingIdx)
        .map((o) => ({ ...o, role: o.role === 'intro' ? ('content' as const) : o.role })),
    ];
  } else {
    next = [buildOrientationIntroOutline(input), ...outlines];
  }

  return next.map((o, index) => ({
    ...o,
    id: o.id || nanoid(),
    order: index + 1,
    role: index === 0 && isOrientationIntroOutline(o) ? 'intro' : o.role === 'intro' ? 'content' : o.role,
  }));
}
