/**
 * Decide whether managed TTS should run for scene generation / backfill,
 * and surface a human-readable skip reason when it should not.
 */
import {
  BROWSER_NATIVE_TTS_PROVIDER_ID,
  isTTSProviderEnabled,
  listEnabledTTSProviderIds,
} from '@/lib/audio/provider-enablement';
import type { TTSProviderId } from '@/lib/audio/types';
import { useSettingsStore } from '@/lib/store/settings';
import { createLogger } from '@/lib/logger';

const log = createLogger('TtsReadiness');

export type TtsGenerationPlan =
  | { ready: true; providerId: TTSProviderId; switchedFromBrowserNative: boolean }
  | { ready: false; reason: string };

/**
 * Resolve which TTS provider should pre-generate/store audio.
 * Browser-native cannot store blobs — if the user left it selected but has a
 * managed provider configured, prefer the managed one for generation.
 */
export function resolveTtsGenerationPlan(): TtsGenerationPlan {
  const settings = useSettingsStore.getState();
  if (!settings.ttsEnabled) {
    return { ready: false, reason: 'TTS master toggle is off (Settings → TTS)' };
  }

  const configs = settings.ttsProvidersConfig;
  let providerId = settings.ttsProviderId;
  let switchedFromBrowserNative = false;

  if (providerId === BROWSER_NATIVE_TTS_PROVIDER_ID) {
    const managed = listEnabledTTSProviderIds(configs).find(
      (id) => id !== BROWSER_NATIVE_TTS_PROVIDER_ID,
    );
    if (managed) {
      providerId = managed;
      switchedFromBrowserNative = true;
      log.warn(
        `Selected TTS is browser-native (no stored audio). Using managed provider "${managed}" for generation.`,
      );
    } else if (
      !isTTSProviderEnabled(BROWSER_NATIVE_TTS_PROVIDER_ID, configs[BROWSER_NATIVE_TTS_PROVIDER_ID])
    ) {
      return {
        ready: false,
        reason:
          'TTS provider is browser-native but it is disabled, and no managed TTS provider is enabled',
      };
    } else {
      return {
        ready: false,
        reason:
          'TTS provider is browser-native — audio is spoken at playback time and is not stored as files',
      };
    }
  }

  if (!isTTSProviderEnabled(providerId, configs[providerId])) {
    return {
      ready: false,
      reason: `TTS provider "${providerId}" is not enabled/configured (need API key or server TTS env)`,
    };
  }

  return { ready: true, providerId, switchedFromBrowserNative };
}

/** Apply a generation plan: switch global provider away from browser-native when needed. */
export function applyTtsGenerationPlan(plan: Extract<TtsGenerationPlan, { ready: true }>): void {
  if (!plan.switchedFromBrowserNative) return;
  const settings = useSettingsStore.getState();
  if (settings.ttsProviderId === plan.providerId) return;
  settings.setTTSProvider(plan.providerId);
  log.info(`Switched ttsProviderId to "${plan.providerId}" so audio can be pre-generated and stored`);
}
