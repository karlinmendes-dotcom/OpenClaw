import { describe, expect, it } from 'vitest';
import { ecaToSceneOutlines } from '@/lib/mpe/adapters/eca-to-outlines';
import { fallbackEca, fallbackConcept, fallbackProfile, fallbackResearch } from '@/lib/mpe/agents/design-agents';

describe('ecaToSceneOutlines', () => {
  it('maps four MPE layers into ordered SceneOutline[] with metadata', () => {
    const requirement = 'Aprender aislamiento LOTO en mantenimiento eléctrico';
    const profile = fallbackProfile(requirement);
    const research = fallbackResearch(requirement);
    const concept = fallbackConcept(requirement);
    const eca = fallbackEca({ requirement, profile, research, conceptCore: concept });

    const outlines = ecaToSceneOutlines(eca);
    expect(outlines.length).toBeGreaterThanOrEqual(5);
    expect(outlines[0].role).toBe('intro');
    expect(outlines[0].order).toBe(1);
    expect(outlines[0].id).toBe('scene_00_intro');
    // Content scenes must not be title-promoted; real cover is always prepended
    expect(outlines.filter((o) => o.role === 'intro')).toHaveLength(1);
    expect(outlines.every((o) => o.mpeLayer)).toBe(true);
    expect(outlines.some((o) => o.mpeLayer === 'panoramica' && o.role !== 'intro')).toBe(true);
    expect(outlines.some((o) => o.mpeLayer === 'conceptual')).toBe(true);
    expect(outlines.some((o) => o.mpeLayer === 'focal')).toBe(true);
    expect(outlines.some((o) => o.mpeLayer === 'integrativa')).toBe(true);
    expect(outlines.filter((o) => o.role !== 'intro').every((o) => o.mpeTransferJustification)).toBe(
      true,
    );
  });
});
