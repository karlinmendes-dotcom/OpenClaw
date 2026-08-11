/**
 * Deterministic orientation / “scene 00” cover slide for learning paths.
 * Prepended so content scenes start at order 2.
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

function looksLikeIntro(outline: SceneOutline): boolean {
  if (outline.role === 'intro') return true;
  const title = (outline.title || '').toLowerCase();
  return (
    outline.id === 'scene_00_intro' ||
    /^introducci[oó]n$|^introduction$|^bienvenida$|^welcome$|^portada$|^orientaci[oó]n$/.test(
      title.trim(),
    )
  );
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
 * Ensures outlines start with an orientation intro. If one already exists, marks it
 * as role=intro and renumbers. Otherwise prepends a new cover slide.
 */
export function ensureOrientationIntro(
  outlines: SceneOutline[],
  input: OrientationIntroInput,
): SceneOutline[] {
  if (!outlines.length) {
    return [buildOrientationIntroOutline(input)];
  }

  const existingIdx = outlines.findIndex(looksLikeIntro);
  let next: SceneOutline[];

  if (existingIdx === 0) {
    next = outlines.map((o, i) =>
      i === 0 ? { ...o, role: 'intro' as const, id: o.id || 'scene_00_intro' } : o,
    );
  } else if (existingIdx > 0) {
    const intro = { ...outlines[existingIdx], role: 'intro' as const };
    next = [intro, ...outlines.filter((_, i) => i !== existingIdx)];
  } else {
    next = [buildOrientationIntroOutline(input), ...outlines];
  }

  return next.map((o, index) => ({
    ...o,
    id: o.id || nanoid(),
    order: index + 1,
  }));
}
