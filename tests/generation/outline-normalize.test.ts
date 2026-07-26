import { describe, expect, it } from 'vitest';
import {
  applyOutlineFallbacks,
  normalizeOutlineSceneType,
} from '@/lib/generation/outline-generator';
import type { SceneOutline } from '@/lib/types/generation';

function baseOutline(overrides: Partial<SceneOutline>): SceneOutline {
  return {
    id: 'o1',
    type: 'slide',
    title: 'Anatomía de los Datos',
    description: 'Explorar variables',
    keyPoints: ['volumen', 'velocidad', 'variedad'],
    order: 2,
    ...overrides,
  };
}

describe('normalizeOutlineSceneType', () => {
  it('coerces type=simulation into interactive + widgetType', () => {
    const outline = normalizeOutlineSceneType(
      baseOutline({ type: 'simulation' as SceneOutline['type'] }),
    );
    expect(outline.type).toBe('interactive');
    expect(outline.widgetType).toBe('simulation');
    expect(outline.widgetOutline?.concept).toBe('Anatomía de los Datos');
    expect(outline.widgetOutline?.keyVariables).toEqual(['volumen', 'velocidad', 'variedad']);
  });

  it('falls back unknown types to slide', () => {
    const outline = normalizeOutlineSceneType(
      baseOutline({ type: 'workshop' as SceneOutline['type'] }),
    );
    expect(outline.type).toBe('slide');
  });

  it('leaves valid types unchanged', () => {
    const outline = normalizeOutlineSceneType(baseOutline({ type: 'quiz' }));
    expect(outline.type).toBe('quiz');
  });
});

describe('applyOutlineFallbacks', () => {
  it('normalizes widget-as-scene before interactive validation', () => {
    const outline = applyOutlineFallbacks(
      baseOutline({ type: 'simulation' as SceneOutline['type'] }),
      true,
    );
    expect(outline.type).toBe('interactive');
    expect(outline.widgetType).toBe('simulation');
  });
});
