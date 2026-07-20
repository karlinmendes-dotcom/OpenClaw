/**
 * MPE Pedagogical Simulator (Agent 6) — runtime layer progression.
 * Does not invent content; advances through pre-materialized scenes by mpeLayer.
 */

'use client';

import { create } from 'zustand';
import type { MpeLayer } from '@/lib/mpe/types';
import { appendOccEvent } from '@/lib/mpe/occ';
import type { SceneOutline } from '@/lib/types/generation';

const LAYER_ORDER: MpeLayer[] = ['panoramica', 'conceptual', 'focal', 'integrativa'];

export interface MpeSimulatorState {
  stageId: string | null;
  sessionId: string | null;
  ecaId: string | null;
  enabled: boolean;
  currentLayer: MpeLayer;
  completedLayers: MpeLayer[];
  init: (input: {
    stageId: string;
    sessionId: string;
    ecaId?: string;
    outlines?: SceneOutline[] | null;
  }) => void;
  layerForSceneOrder: (order: number, outlines: SceneOutline[]) => MpeLayer | null;
  completeLayer: (layer: MpeLayer) => Promise<void>;
  advanceToLayer: (layer: MpeLayer) => Promise<void>;
  reset: () => void;
}

function firstLayerFromOutlines(outlines?: SceneOutline[] | null): MpeLayer {
  const withLayer = outlines?.find((o) => o.mpeLayer)?.mpeLayer;
  return withLayer || 'panoramica';
}

export const useMpeSimulator = create<MpeSimulatorState>((set, get) => ({
  stageId: null,
  sessionId: null,
  ecaId: null,
  enabled: false,
  currentLayer: 'panoramica',
  completedLayers: [],

  init: (input) => {
    set({
      stageId: input.stageId,
      sessionId: input.sessionId,
      ecaId: input.ecaId || null,
      enabled: true,
      currentLayer: firstLayerFromOutlines(input.outlines),
      completedLayers: [],
    });
  },

  layerForSceneOrder: (order, outlines) => {
    const scene = outlines.find((o) => o.order === order);
    return scene?.mpeLayer || null;
  },

  completeLayer: async (layer) => {
    const state = get();
    if (!state.enabled || !state.sessionId || !state.stageId) return;
    if (state.completedLayers.includes(layer)) return;

    await appendOccEvent({
      sessionId: state.sessionId,
      stageId: state.stageId,
      ecaId: state.ecaId || undefined,
      type: 'layer_completed',
      phase: 'simulating',
      layer,
      payload: { layer },
    });

    const completedLayers = [...state.completedLayers, layer];
    const idx = LAYER_ORDER.indexOf(layer);
    const next = LAYER_ORDER[idx + 1];
    set({
      completedLayers,
      currentLayer: next || layer,
    });
  },

  advanceToLayer: async (layer) => {
    const state = get();
    if (!state.enabled || !state.sessionId) return;
    await appendOccEvent({
      sessionId: state.sessionId,
      stageId: state.stageId || undefined,
      ecaId: state.ecaId || undefined,
      type: 'phase_activated',
      phase: 'simulating',
      layer,
      payload: { currentLayer: layer },
    });
    set({ currentLayer: layer });
  },

  reset: () =>
    set({
      stageId: null,
      sessionId: null,
      ecaId: null,
      enabled: false,
      currentLayer: 'panoramica',
      completedLayers: [],
    }),
}));

export function getMpeLayerLabel(layer: MpeLayer, locale = 'es'): string {
  const labels: Record<MpeLayer, { es: string; en: string }> = {
    panoramica: { es: 'Panorámica', en: 'Panoramic' },
    conceptual: { es: 'Conceptual', en: 'Conceptual' },
    focal: { es: 'Focal', en: 'Focal' },
    integrativa: { es: 'Integrativa', en: 'Integrative' },
  };
  return locale.startsWith('es') ? labels[layer].es : labels[layer].en;
}

export { LAYER_ORDER as MPE_LAYER_ORDER };
