import { useState, useRef, useCallback } from 'react';
import { ASR_PROVIDERS } from '@/lib/audio/constants';
import { normalizeASRUploadAudio } from '@/lib/audio/wav-utils';
import type { ASRProviderId } from '@/lib/audio/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('AudioRecorder');

export type AudioRecorderErrorCode =
  | 'unsupported'
  | 'aborted'
  | 'no-speech'
  | 'audio-capture'
  | 'not-allowed'
  | 'network'
  | 'transcription-failed'
  | 'mic-start-failed'
  | 'unknown';

export interface UseAudioRecorderOptions {
  onTranscription?: (text: string) => void;
  /** Receives a stable error code; UI should map via i18n. */
  onError?: (error: AudioRecorderErrorCode) => void;
  /** When true and using browser-native ASR, recognition stays active until explicitly stopped. */
  continuous?: boolean;
}

/** Map short ISO / store codes to BCP-47 for Web Speech API. */
export function toSpeechRecognitionLang(lang: string | undefined): string {
  if (!lang || lang === 'auto') {
    return typeof navigator !== 'undefined' ? navigator.language || 'es-ES' : 'es-ES';
  }
  if (lang.includes('-')) return lang;
  const map: Record<string, string> = {
    zh: 'zh-CN',
    en: 'en-US',
    es: 'es-ES',
    ja: 'ja-JP',
    ko: 'ko-KR',
    fr: 'fr-FR',
    de: 'de-DE',
    pt: 'pt-BR',
    it: 'it-IT',
    ru: 'ru-RU',
    ar: 'ar-SA',
  };
  return map[lang] || lang;
}

function isUsableServerAsr(
  providerId: string,
  config:
    | {
        apiKey?: string;
        baseUrl?: string;
        isServerConfigured?: boolean;
        enabled?: boolean;
      }
    | undefined,
): boolean {
  if (providerId === 'browser-native') return false;
  if (config?.enabled === false) return false;
  if (config?.isServerConfigured) return true;
  if (config?.apiKey?.trim()) return true;
  // Some providers only need a base URL (self-hosted)
  const def = ASR_PROVIDERS[providerId as keyof typeof ASR_PROVIDERS];
  if (def && !def.requiresApiKey && (config?.baseUrl?.trim() || def.defaultBaseUrl)) return true;
  return false;
}

async function resolveServerAsrFallback(): Promise<ASRProviderId | null> {
  const { useSettingsStore } = await import('@/lib/store/settings');
  const { asrProviderId, asrProvidersConfig } = useSettingsStore.getState();

  if (isUsableServerAsr(asrProviderId, asrProvidersConfig?.[asrProviderId])) {
    return asrProviderId;
  }

  for (const [id, cfg] of Object.entries(asrProvidersConfig || {})) {
    if (isUsableServerAsr(id, cfg)) return id as ASRProviderId;
  }
  return null;
}

export function useAudioRecorder(options: UseAudioRecorderOptions = {}) {
  const { onTranscription, onError, continuous = false } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Web Speech API not typed
  const speechRecognitionRef = useRef<any>(null);
  const busyRef = useRef(false);
  /** One-shot override so network-fallback can force MediaRecorder path */
  const forceServerAsrRef = useRef<ASRProviderId | null>(null);
  /** Suppress SpeechRecognition.onend while starting server-ASR fallback */
  const suppressingSpeechEndRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const resetRecordingUi = useCallback(() => {
    busyRef.current = false;
    setIsRecording(false);
    setRecordingTime(0);
    clearTimer();
  }, []);

  const transcribeAudio = useCallback(
    async (audioBlob: Blob, providerOverride?: ASRProviderId | null) => {
      setIsProcessing(true);

      try {
        const formData = new FormData();

        if (typeof window !== 'undefined') {
          const { useSettingsStore } = await import('@/lib/store/settings');
          const { asrProviderId, asrLanguage, asrProvidersConfig } = useSettingsStore.getState();
          const providerId = providerOverride || asrProviderId;
          const uploadAudio = await normalizeASRUploadAudio(providerId, audioBlob);
          formData.append('audio', uploadAudio.blob, uploadAudio.fileName);

          formData.append('providerId', providerId);
          formData.append(
            'modelId',
            asrProvidersConfig?.[providerId]?.modelId ||
              ASR_PROVIDERS[providerId as keyof typeof ASR_PROVIDERS]?.defaultModelId ||
              '',
          );
          formData.append('language', asrLanguage);

          const providerConfig = asrProvidersConfig?.[providerId];
          if (providerConfig?.apiKey?.trim()) {
            formData.append('apiKey', providerConfig.apiKey);
          }
          const effectiveBaseUrl =
            providerConfig?.baseUrl?.trim() || providerConfig?.customDefaultBaseUrl || '';
          if (effectiveBaseUrl) {
            formData.append('baseUrl', effectiveBaseUrl);
          }
        } else {
          formData.append('audio', audioBlob, 'recording.webm');
        }

        const response = await fetch('/api/transcription', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(error.error || 'Transcription failed');
        }

        const result = await response.json();
        onTranscription?.(result.text);
      } catch (error) {
        log.error('Transcription error:', error);
        onError?.('transcription-failed');
      } finally {
        setIsProcessing(false);
        setRecordingTime(0);
      }
    },
    [onTranscription, onError],
  );

  const startMediaRecorderCapture = useCallback(
    async (providerOverride?: ASRProviderId | null) => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm',
      });

      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, {
          type: 'audio/webm',
        });
        await transcribeAudio(audioBlob, providerOverride);
        busyRef.current = false;
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    },
    [transcribeAudio],
  );

  const startRecording = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      if (typeof window !== 'undefined') {
        const { useSettingsStore } = await import('@/lib/store/settings');
        const { asrProviderId, asrLanguage } = useSettingsStore.getState();
        const forceServer = forceServerAsrRef.current;
        forceServerAsrRef.current = null;

        if (!forceServer && asrProviderId === 'browser-native') {
          if (!window.SpeechRecognition && !window.webkitSpeechRecognition) {
            onError?.('unsupported');
            busyRef.current = false;
            return;
          }

          const SpeechRecognitionCtor = (window.SpeechRecognition ||
            window.webkitSpeechRecognition)!;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Web Speech API instance shape isn't in lib.dom
          const recognition: any = new SpeechRecognitionCtor();

          recognition.lang = toSpeechRecognitionLang(asrLanguage);
          recognition.continuous = continuous;
          recognition.interimResults = false;

          recognition.onstart = () => {
            setIsRecording(true);
            setRecordingTime(0);
            timerRef.current = setInterval(() => {
              setRecordingTime((prev) => prev + 1);
            }, 1000);
          };

          recognition.onresult = (event: {
            resultIndex: number;
            results: {
              [index: number]: {
                isFinal: boolean;
                [index: number]: { transcript: string };
              };
              length: number;
            };
          }) => {
            let transcript = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const result = event.results[i];
              if (result.isFinal && result[0]?.transcript) {
                transcript += result[0].transcript;
              }
            }
            if (transcript) {
              onTranscription?.(transcript);
            }
          };

          recognition.onerror = async (event: { error: string }) => {
            const code = event.error as string;

            if (code === 'aborted') {
              resetRecordingUi();
              return;
            }

            // Chromium's Web Speech API talks to Google; "network" is common
            // offline, in non-Chrome browsers, or when Google is blocked.
            // Fall back to a configured server ASR when possible.
            if (code === 'network') {
              log.warn(
                'Browser speech recognition network error — trying server ASR fallback',
              );
              suppressingSpeechEndRef.current = true;
              speechRecognitionRef.current = null;
              resetRecordingUi();

              const fallback = await resolveServerAsrFallback();
              if (fallback) {
                busyRef.current = true;
                try {
                  await startMediaRecorderCapture(fallback);
                  suppressingSpeechEndRef.current = false;
                  return;
                } catch (fallbackError) {
                  log.error('Server ASR fallback failed:', fallbackError);
                  suppressingSpeechEndRef.current = false;
                  busyRef.current = false;
                  onError?.('mic-start-failed');
                  return;
                }
              }

              suppressingSpeechEndRef.current = false;
              onError?.('network');
              return;
            }

            log.error('Speech recognition error:', code);

            const mapped: AudioRecorderErrorCode =
              code === 'no-speech'
                ? 'no-speech'
                : code === 'audio-capture'
                  ? 'audio-capture'
                  : code === 'not-allowed'
                    ? 'not-allowed'
                    : 'unknown';

            onError?.(mapped);
            resetRecordingUi();
          };

          recognition.onend = () => {
            if (suppressingSpeechEndRef.current) return;
            busyRef.current = false;
            setIsRecording(false);
            setRecordingTime(0);
            clearTimer();
          };

          recognition.start();
          speechRecognitionRef.current = recognition;
          return;
        }

        await startMediaRecorderCapture(forceServer);
        return;
      }

      await startMediaRecorderCapture(null);
    } catch (error) {
      busyRef.current = false;
      log.error('Failed to start recording:', error);
      onError?.('mic-start-failed');
    }
  }, [onTranscription, onError, continuous, startMediaRecorderCapture, resetRecordingUi]);

  const stopRecording = useCallback(() => {
    if (speechRecognitionRef.current) {
      speechRecognitionRef.current.stop();
      speechRecognitionRef.current = null;
      resetRecordingUi();
      return;
    }

    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      busyRef.current = false;
      setIsRecording(false);
      clearTimer();
    }
  }, [isRecording, resetRecordingUi]);

  const cancelRecording = useCallback(() => {
    if (speechRecognitionRef.current) {
      speechRecognitionRef.current.onresult = null;
      speechRecognitionRef.current.onerror = null;
      speechRecognitionRef.current.stop();
      speechRecognitionRef.current = null;
      resetRecordingUi();
      return;
    }

    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();

      if (mediaRecorderRef.current.stream) {
        mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      }

      resetRecordingUi();
      audioChunksRef.current = [];
    }
  }, [isRecording, resetRecordingUi]);

  return {
    isRecording,
    isProcessing,
    recordingTime,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
