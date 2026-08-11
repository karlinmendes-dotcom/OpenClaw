/**
 * Detect brand manuals in document corpora and extract a BrandProfile.
 */

import type { LanguageModel } from 'ai';
import { callLLM, type ThinkingConfig } from '@/lib/ai/llm';
import type { BrandProfile } from '@/lib/types/brand';
import { normalizeHexColor } from '@/lib/types/brand';
import { createLogger } from '@/lib/logger';

const log = createLogger('ExtractBrand');

const BRAND_SIGNAL =
  /\b(manual\s+de\s+marca|brand\s+guidelines?|brand\s+book|identidad\s+(?:visual|de\s+marca)|uso\s+de\s+logo|logotipo|tipograf[ií]as?|typography|pantone|hex\s*#|rgb\s*\(|paleta\s+de\s+colores|colores?\s+corporativos?|color\s+palette|corporate\s+identity|gu[ií]a\s+de\s+estilo|style\s+guide|brand\s+identity|identidad\s+corporativa)\b/i;

/** Loose hex tokens (#RGB / #RRGGBB) — used as a soft signal when keywords are sparse. */
const LOOSE_HEX = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g;

export function looksLikeBrandManual(text: string): boolean {
  if (!text?.trim()) return false;
  const sample = text.slice(0, 80_000);
  const hits = sample.match(new RegExp(BRAND_SIGNAL.source, 'gi'));
  const keywordHits = hits?.length ?? 0;
  if (keywordHits >= 2) return true;
  if (BRAND_SIGNAL.test(sample.slice(0, 4000))) return true;
  // Soft gate: one brand keyword + several hexes, or many hexes alone
  const hexHits = sample.match(LOOSE_HEX)?.length ?? 0;
  if (keywordHits >= 1 && hexHits >= 3) return true;
  if (hexHits >= 6) return true;
  return false;
}

function normalizeBrandProfile(parsed: BrandProfile): BrandProfile {
  const sampleHexes = (parsed.sampleHexes || [])
    .map((h) => normalizeHexColor(h))
    .filter((h): h is string => Boolean(h))
    .slice(0, 12);

  return {
    detected: Boolean(parsed.detected),
    primaryColor: normalizeHexColor(parsed.primaryColor) || sampleHexes[0],
    secondaryColor: normalizeHexColor(parsed.secondaryColor) || sampleHexes[1],
    accentColor: normalizeHexColor(parsed.accentColor) || sampleHexes[2],
    backgroundColor: normalizeHexColor(parsed.backgroundColor),
    fontColor: normalizeHexColor(parsed.fontColor),
    fontHeading: parsed.fontHeading || undefined,
    fontBody: parsed.fontBody || undefined,
    logoNotes: parsed.logoNotes || undefined,
    logoUrl: parsed.logoUrl || undefined,
    doDont: parsed.doDont?.filter(Boolean).slice(0, 12),
    tone: parsed.tone || undefined,
    promptSummary: parsed.promptSummary || undefined,
    sampleHexes: sampleHexes.length ? sampleHexes : undefined,
  };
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
    return normalizeBrandProfile({ ...parsed, detected: Boolean(parsed.detected) });
  } catch {
    return null;
  }
}

export interface ExtractBrandOptions {
  /**
   * Skip the keyword gate and always ask the LLM.
   * Use when the user explicitly requests re-extraction from authoring docs.
   */
  force?: boolean;
}

/**
 * If the corpus looks like / contains a brand manual, extract structured tokens.
 * Returns null when no brand signals are found (unless `force`).
 */
export async function extractBrandProfileFromCorpus(
  text: string,
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
  options?: ExtractBrandOptions,
): Promise<BrandProfile | null> {
  const force = Boolean(options?.force);
  if (!force && !looksLikeBrandManual(text)) {
    return null;
  }

  log.info(
    force
      ? 'Force brand extract — skipping signal gate'
      : 'Brand manual signals detected — extracting BrandProfile',
  );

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
  "logoUrl": "url if present or null",
  "doDont": ["short rules"],
  "tone": "tone of voice or null",
  "promptSummary": "2-4 sentence brand brief for slide designers",
  "sampleHexes": ["#RRGGBB"]
}
If the document is NOT a brand manual and has no usable visual identity tokens, return {"detected": false}.
Always normalize colors to #RRGGBB (6 hex digits). Collect distinct hexes into sampleHexes.`,
      prompt: excerpt,
    },
    'document-extract-brand',
    undefined,
    thinkingConfig ?? undefined,
  );

  const parsed = parseBrandJson(result.text);
  if (!parsed?.detected) {
    // Force mode: if LLM found hexes but set detected false, still surface a draft
    if (force && parsed?.sampleHexes?.length) {
      return {
        ...parsed,
        detected: true,
        primaryColor: parsed.primaryColor || parsed.sampleHexes[0],
      };
    }
    return null;
  }

  return {
    ...parsed,
    detected: true,
  };
}
