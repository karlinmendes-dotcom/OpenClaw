/**
 * POST /api/document/summarize-corpus
 * Map-reduce the FULL document extract into a prompt-sized knowledge brief.
 */

import { NextRequest } from 'next/server';
import { MAX_PDF_CONTENT_CHARS } from '@/lib/constants/generation';
import { summarizeCorpusIfNeeded } from '@/lib/document/summarize-corpus';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { resolveModelFromRequest } from '@/lib/server/resolve-model';
import { createLogger } from '@/lib/logger';

const log = createLogger('SummarizeCorpusAPI');

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body.text === 'string' ? body.text : '';
    const maxChars =
      typeof body.maxChars === 'number' && body.maxChars > 0
        ? body.maxChars
        : MAX_PDF_CONTENT_CHARS;

    if (!text.trim()) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'text is required');
    }

    const { model, thinkingConfig } = await resolveModelFromRequest(
      req,
      body,
      'scene-outlines-stream',
    );

    const result = await summarizeCorpusIfNeeded(text, model, {
      maxChars,
      thinkingConfig,
    });

    log.info(
      `summarize done: original=${result.originalLength} summarized=${result.summarized} chunks=${result.chunkCount} out=${result.text.length}`,
    );

    return apiSuccess({
      text: result.text,
      summarized: result.summarized,
      chunkCount: result.chunkCount,
      originalLength: result.originalLength,
    });
  } catch (error) {
    log.error('summarize-corpus failed', error);
    return apiError(
      'INTERNAL_ERROR',
      500,
      error instanceof Error ? error.message : 'Failed to summarize document corpus',
    );
  }
}
