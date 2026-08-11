/**
 * POST /api/document/extract-brand
 * Detect brand manuals in a document corpus and return a BrandProfile.
 */

import { NextRequest } from 'next/server';
import { extractBrandProfileFromCorpus } from '@/lib/document/extract-brand';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { resolveModelFromRequest } from '@/lib/server/resolve-model';
import { createLogger } from '@/lib/logger';

const log = createLogger('ExtractBrandAPI');

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body.text === 'string' ? body.text : '';
    if (!text.trim()) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'text is required');
    }

    const force = Boolean(body.force);

    const { model, thinkingConfig } = await resolveModelFromRequest(
      req,
      body,
      'scene-outlines-stream',
    );

    const brandProfile = await extractBrandProfileFromCorpus(text, model, thinkingConfig, {
      force,
    });

    log.info(`brand extract: detected=${Boolean(brandProfile?.detected)} force=${force}`);

    return apiSuccess({
      brandProfile: brandProfile ?? null,
      detected: Boolean(brandProfile?.detected),
    });
  } catch (error) {
    log.error('extract-brand failed', error);
    return apiError(
      'INTERNAL_ERROR',
      500,
      error instanceof Error ? error.message : 'Failed to extract brand profile',
    );
  }
}
