/**
 * Detect brand manuals in document corpora and extract a BrandProfile.
 */

import type { LanguageModel } from 'ai';
import { callLLM, type ThinkingConfig } from '@/lib/ai/llm';
import type { BrandProfile } from '@/lib/types/brand';
import { createLogger } from '@/lib/logger';

const log = createLogger('ExtractBrand');

const BRAND_SIGNAL =
  /\b(manual\s+de\s+marca|brand\s+guidelines?|brand\s+book|identidad\s+visual|uso\s+de\s+logo|logotipo|tipograf[ií]as?|typography|pantone|hex\s*#|rgb\s*\(|paleta\s+de\s+colores|color\s+palette|corporate\s+identity|gu[ií]a\s+de\s+estilo|style\s+guide)\b/i;

export function looksLikeBrandManual(text: string): boolean {
  if (!text?.trim()) return false;
  const sample = text.slice(0, 80_000);
  const hits = sample.match(new RegExp(BRAND_SIGNAL.source, 'gi'));
  return (hits?.length ?? 0) >= 2 || BRAND_SIGNAL.test(sample.slice(0, 4000));
}

function parseBrandJson(text: string): BrandProfile | null {
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');
  }
  try {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as BrandProfile;
    if (!parsed || typeof parsed !== 'object') return null;
    return { ...parsed, detected: Boolean(parsed.detected) };
  } catch {
    return null;
  }
}

/**
 * If the corpus looks like / contains a brand manual, extract structured tokens.
 * Returns null when no brand signals are found.
 */
export async function extractBrandProfileFromCorpus(
  text: string,
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
): Promise<BrandProfile | null> {
  if (!looksLikeBrandManual(text)) {
    return null;
  }

  log.info('Brand manual signals detected — extracting BrandProfile');

  // Cap extract payload; prefer sections that mention brand keywords
  const excerpt =
    text.length <= 60_000
      ? text
      : [
          text.slice(0, 25_000),
          '\n\n…\n\n',
          text.slice(Math.floor(text.length / 2) - 10_000, Math.floor(text.length / 2) + 10_000),
          '\n\n…\n\n',
          text.slice(-20_000),
        ].join('');

  const result = await callLLM(
    {
      model,
      system: `You extract brand / visual identity guidelines from documents.
Return ONLY JSON:
{
  "detected": true,
  "primaryColor": "#RRGGBB or null",
  "secondaryColor": "#RRGGBB or null",
  "accentColor": "#RRGGBB or null",
  "backgroundColor": "#RRGGBB or null",
  "fontColor": "#RRGGBB or null",
  "fontHeading": "font name or null",
  "fontBody": "font name or null",
  "logoNotes": "short logo usage notes or null",
  "doDont": ["short rules"],
  "tone": "tone of voice or null",
  "promptSummary": "2-4 sentence brand brief for slide designers"
}
If the document is NOT a brand manual, return {"detected": false}.
Normalize colors to #RRGGBB when possible.`,
      prompt: excerpt,
    },
    'document-extract-brand',
    undefined,
    thinkingConfig ?? undefined,
  );

  const parsed = parseBrandJson(result.text);
  if (!parsed?.detected) return null;

  return {
    detected: true,
    primaryColor: parsed.primaryColor || undefined,
    secondaryColor: parsed.secondaryColor || undefined,
    accentColor: parsed.accentColor || undefined,
    backgroundColor: parsed.backgroundColor || undefined,
    fontColor: parsed.fontColor || undefined,
    fontHeading: parsed.fontHeading || undefined,
    fontBody: parsed.fontBody || undefined,
    logoNotes: parsed.logoNotes || undefined,
    doDont: parsed.doDont?.filter(Boolean).slice(0, 12),
    tone: parsed.tone || undefined,
    promptSummary: parsed.promptSummary || undefined,
  };
}
