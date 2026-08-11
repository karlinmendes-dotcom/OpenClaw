/**
 * Chunk + map-reduce summarization for long document extracts.
 * Processes the FULL corpus, then reduces into a structured brief that fits
 * the generation prompt budget (MAX_PDF_CONTENT_CHARS).
 */

import type { LanguageModel } from 'ai';
import { callLLM, type ThinkingConfig } from '@/lib/ai/llm';
import { MAX_PDF_CONTENT_CHARS } from '@/lib/constants/generation';
import { createLogger } from '@/lib/logger';

const log = createLogger('SummarizeCorpus');

/** Soft chunk size for map pass (characters). */
const CHUNK_CHARS = 24_000;
/** Overlap so section boundaries aren't lost between chunks. */
const CHUNK_OVERLAP = 800;

export interface SummarizeCorpusResult {
  summary: string;
  chunkCount: number;
  originalLength: number;
  summarized: true;
}

function splitIntoChunks(text: string, chunkSize = CHUNK_CHARS, overlap = CHUNK_OVERLAP): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    let end = Math.min(start + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const window = cleaned.slice(start, end);
      const breakAt = Math.max(
        window.lastIndexOf('\n\n'),
        window.lastIndexOf('\n'),
        window.lastIndexOf('. '),
      );
      if (breakAt > chunkSize * 0.5) {
        end = start + breakAt + 1;
      }
    }
    chunks.push(cleaned.slice(start, end).trim());
    if (end >= cleaned.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks.filter(Boolean);
}

async function summarizeChunk(
  chunk: string,
  index: number,
  total: number,
  model: LanguageModel,
  thinkingConfig?: ThinkingConfig | null,
): Promise<string> {
  const result = await callLLM(
    {
      model,
      system: `You extract durable teaching knowledge from a document fragment.
Return concise Spanish/English matching the source language.
Preserve: procedures, rules, exceptions, definitions, numbers, proper names, brand/visual identity cues (colors, fonts, logos), and safety/compliance notes.
Omit boilerplate, page numbers, and repeated headers.
Output plain text bullet points, no markdown fences.`,
      prompt: `Fragment ${index + 1}/${total}:\n\n${chunk}`,
    },
    'document-summarize-map',
    undefined,
    thinkingConfig ?? undefined,
  );
  return result.text.trim();
}

async function reduceSummaries(
  partials: string[],
  model: LanguageModel,
  maxChars: number,
  thinkingConfig?: ThinkingConfig | null,
): Promise<string> {
  const joined = partials
    .map((p, i) => `### Fragment summary ${i + 1}\n${p}`)
    .join('\n\n');

  const result = await callLLM(
    {
      model,
      system: `You merge fragment summaries into ONE structured knowledge brief for instructional design.
Sections (use only those with content):
1. Purpose & scope
2. Key concepts & definitions
3. Procedures / workflows
4. Rules, criteria & decision points
5. Exceptions & risks
6. Glossary / named entities
7. Brand & visual identity (colors, typography, logo usage, tone) — only if present
Keep the brief under ${maxChars} characters. Prefer concrete facts over fluff. Plain text.`,
      prompt: joined,
    },
    'document-summarize-reduce',
    undefined,
    thinkingConfig ?? undefined,
  );

  let summary = result.text.trim();
  if (summary.length > maxChars) {
    summary = summary.slice(0, maxChars);
    const lastBreak = Math.max(summary.lastIndexOf('\n'), summary.lastIndexOf('. '));
    if (lastBreak > maxChars * 0.7) summary = summary.slice(0, lastBreak + 1);
  }
  return summary.trim();
}

/**
 * If `text` fits the budget, returns it unchanged (summarized: false).
 * Otherwise map-reduces the entire text into a structured brief ≤ maxChars.
 */
export async function summarizeCorpusIfNeeded(
  text: string,
  model: LanguageModel,
  options?: {
    maxChars?: number;
    thinkingConfig?: ThinkingConfig | null;
  },
): Promise<{ text: string; summarized: boolean; chunkCount: number; originalLength: number }> {
  const maxChars = options?.maxChars ?? MAX_PDF_CONTENT_CHARS;
  const originalLength = text.length;
  if (!text.trim()) {
    return { text: '', summarized: false, chunkCount: 0, originalLength: 0 };
  }
  if (originalLength <= maxChars) {
    return { text, summarized: false, chunkCount: 1, originalLength };
  }

  const chunks = splitIntoChunks(text);
  log.info(`Summarizing corpus: ${originalLength} chars → ${chunks.length} chunks → ≤${maxChars}`);

  const partials: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    partials.push(await summarizeChunk(chunks[i], i, chunks.length, model, options?.thinkingConfig));
  }

  // If map output still exceeds budget, reduce; also reduce when many chunks for coherence
  const mapJoined = partials.join('\n\n');
  const summary =
    mapJoined.length > maxChars || chunks.length > 1
      ? await reduceSummaries(partials, model, maxChars, options?.thinkingConfig)
      : mapJoined;

  return {
    text: summary.slice(0, maxChars),
    summarized: true,
    chunkCount: chunks.length,
    originalLength,
  };
}
