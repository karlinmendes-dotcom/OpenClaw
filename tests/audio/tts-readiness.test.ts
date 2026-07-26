import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/store/settings', () => {
  const state = {
    ttsEnabled: false,
    ttsProviderId: 'elevenlabs-tts' as string,
    ttsProvidersConfig: {
      'browser-native-tts': { enabled: false },
      'elevenlabs-tts': { apiKey: 'sk-test', enabled: true },
      'openai-tts': { apiKey: 'sk-test', enabled: true },
    },
    setTTSProvider: vi.fn((id: string) => {
      state.ttsProviderId = id;
    }),
    setTTSEnabled: vi.fn((enabled: boolean) => {
      state.ttsEnabled = enabled;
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
    s.ttsEnabled = false;
    s.ttsProviderId = 'elevenlabs-tts';
    s.ttsProvidersConfig = {
      'browser-native-tts': { enabled: false },
      'elevenlabs-tts': { apiKey: 'sk-test', enabled: true },
      'openai-tts': { apiKey: 'sk-test', enabled: true },
    };
    vi.mocked(useSettingsStore.getState().setTTSEnabled).mockClear();
    vi.mocked(useSettingsStore.getState().setTTSProvider).mockClear();
  });

  it('auto-enables when master toggle is off but ElevenLabs is configured', () => {
    const plan = resolveTtsGenerationPlan();
    expect(plan.ready).toBe(true);
    if (plan.ready) {
      expect(plan.providerId).toBe('elevenlabs-tts');
      expect(plan.needsMasterEnable).toBe(true);
      applyTtsGenerationPlan(plan);
      expect(useSettingsStore.getState().setTTSEnabled).toHaveBeenCalledWith(true);
    }
  });

  it('switches from browser-native to a managed provider when available', () => {
    const s = useSettingsStore.getState() as {
      ttsEnabled: boolean;
      ttsProviderId: string;
    };
    s.ttsEnabled = true;
    s.ttsProviderId = 'browser-native-tts';
    const plan = resolveTtsGenerationPlan();
    expect(plan.ready).toBe(true);
    if (plan.ready) {
      expect(plan.switchedFromBrowserNative).toBe(true);
      applyTtsGenerationPlan(plan);
      expect(useSettingsStore.getState().setTTSProvider).toHaveBeenCalled();
    }
  });

  it('reports skip reason when TTS is off and nothing is configured', () => {
    const s = useSettingsStore.getState() as {
      ttsEnabled: boolean;
      ttsProviderId: string;
      ttsProvidersConfig: Record<string, { apiKey?: string; enabled?: boolean }>;
    };
    s.ttsEnabled = false;
    s.ttsProviderId = 'browser-native-tts';
    s.ttsProvidersConfig = {
      'browser-native-tts': { enabled: false },
      'elevenlabs-tts': { apiKey: '', enabled: true },
      'openai-tts': { apiKey: '', enabled: true },
    };
    const plan = resolveTtsGenerationPlan();
    expect(plan.ready).toBe(false);
    if (!plan.ready) expect(plan.reason).toMatch(/master toggle is off/i);
  });
});
