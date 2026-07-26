import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/store/settings', () => {
  const state = {
    ttsEnabled: true,
    ttsProviderId: 'browser-native-tts',
    ttsProvidersConfig: {
      'browser-native-tts': { enabled: false },
      'openai-tts': { apiKey: 'sk-test', enabled: true },
    },
    setTTSProvider: vi.fn((id: string) => {
      state.ttsProviderId = id;
    }),
  };
  return {
    useSettingsStore: {
      getState: () => state,
    },
  };
});

import {
  applyTtsGenerationPlan,
  resolveTtsGenerationPlan,
} from '@/lib/audio/tts-readiness';
import { useSettingsStore } from '@/lib/store/settings';

describe('resolveTtsGenerationPlan', () => {
  beforeEach(() => {
    const s = useSettingsStore.getState() as {
      ttsEnabled: boolean;
      ttsProviderId: string;
      ttsProvidersConfig: Record<string, { apiKey?: string; enabled?: boolean }>;
    };
    s.ttsEnabled = true;
    s.ttsProviderId = 'browser-native-tts';
    s.ttsProvidersConfig = {
      'browser-native-tts': { enabled: false },
      'openai-tts': { apiKey: 'sk-test', enabled: true },
    };
  });

  it('switches from browser-native to a managed provider when available', () => {
    const plan = resolveTtsGenerationPlan();
    expect(plan.ready).toBe(true);
    if (plan.ready) {
      expect(plan.providerId).toBe('openai-tts');
      expect(plan.switchedFromBrowserNative).toBe(true);
      applyTtsGenerationPlan(plan);
      expect(useSettingsStore.getState().setTTSProvider).toHaveBeenCalledWith('openai-tts');
    }
  });

  it('reports skip reason when TTS is off', () => {
    (useSettingsStore.getState() as { ttsEnabled: boolean }).ttsEnabled = false;
    const plan = resolveTtsGenerationPlan();
    expect(plan.ready).toBe(false);
    if (!plan.ready) expect(plan.reason).toMatch(/master toggle/i);
  });
});
