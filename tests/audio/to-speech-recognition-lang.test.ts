import { describe, expect, it } from 'vitest';
import { toSpeechRecognitionLang } from '@/lib/hooks/use-audio-recorder';

describe('toSpeechRecognitionLang', () => {
  it('maps short ISO codes to BCP-47', () => {
    expect(toSpeechRecognitionLang('es')).toBe('es-ES');
    expect(toSpeechRecognitionLang('en')).toBe('en-US');
    expect(toSpeechRecognitionLang('zh')).toBe('zh-CN');
  });

  it('keeps full BCP-47 tags', () => {
    expect(toSpeechRecognitionLang('es-MX')).toBe('es-MX');
  });
});
