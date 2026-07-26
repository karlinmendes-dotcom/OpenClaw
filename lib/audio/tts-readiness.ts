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
  | {
      ready: true;
      providerId: TTSProviderId;
      switchedFromBrowserNative: boolean;
      /** Master toggle was off but a managed provider is ready — turn it on. */
      needsMasterEnable: boolean;
    }
  | { ready: false; reason: string };

function firstManagedReadyProvider(
  preferred: TTSProviderId,
  configs: ReturnType<typeof useSettingsStore.getState>['ttsProvidersConfig'],
): TTSProviderId | null {
  if (
    preferred !== BROWSER_NATIVE_TTS_PROVIDER_ID &&
    isTTSProviderEnabled(preferred, configs[preferred])
  ) {
    return preferred;
  }
  return (
    listEnabledTTSProviderIds(configs).find((id) => id !== BROWSER_NATIVE_TTS_PROVIDER_ID) || null
  );
}

/**
 * Resolve which TTS provider should pre-generate/store audio.
 * Browser-native cannot store blobs — if the user left it selected but has a
 * managed provider configured, prefer the managed one for generation.
 *
 * Also: Settings → TTS can look "configured" (API key on ElevenLabs) while the
 * toolbar master toggle (`ttsEnabled`) is still off. In that case we treat the
 * managed provider as ready and auto-enable the master toggle on apply.
 */
export function resolveTtsGenerationPlan(): TtsGenerationPlan {
  const settings = useSettingsStore.getState();
  const configs = settings.ttsProvidersConfig;

  const managed = firstManagedReadyProvider(settings.ttsProviderId, configs);
  if (!settings.ttsEnabled) {
    if (managed) {
      log.warn(
        `TTS master toggle is off, but managed provider "${managed}" is configured — enabling it for generation.`,
      );
      return {
        ready: true,
        providerId: managed,
        switchedFromBrowserNative: settings.ttsProviderId === BROWSER_NATIVE_TTS_PROVIDER_ID,
        needsMasterEnable: true,
      };
    }
    return {
      ready: false,
      reason:
        'TTS master toggle is off and no managed TTS provider (ElevenLabs/OpenAI/…) is configured. Turn on TTS in the toolbar or Settings → TTS.',
    };
  }

  let providerId = settings.ttsProviderId;
  let switchedFromBrowserNative = false;

  if (providerId === BROWSER_NATIVE_TTS_PROVIDER_ID) {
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

  return {
    ready: true,
    providerId,
    switchedFromBrowserNative,
    needsMasterEnable: false,
  };
}

/** Apply a generation plan: enable master toggle and/or switch provider as needed. */
export function applyTtsGenerationPlan(plan: Extract<TtsGenerationPlan, { ready: true }>): void {
  const settings = useSettingsStore.getState();
  if (plan.needsMasterEnable && !settings.ttsEnabled) {
    settings.setTTSEnabled(true);
    log.info('Enabled TTS master toggle because a managed provider is configured');
  }
  if (plan.switchedFromBrowserNative && settings.ttsProviderId !== plan.providerId) {
    settings.setTTSProvider(plan.providerId);
    log.info(
      `Switched ttsProviderId to "${plan.providerId}" so audio can be pre-generated and stored`,
    );
  }
}
