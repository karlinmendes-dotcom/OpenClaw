/**
 * Cerebro MPE design pipeline API (SSE).
 *
 * Events:
 *   phase | profile | research | hitl_org | concept | eca | hitl_learner | done | error
 */

import { NextRequest } from 'next/server';
import { resolveModelFromRequest } from '@/lib/server/resolve-model';
import { apiError } from '@/lib/server/api-response';
import { runMpeDesignPipeline, type MpeDesignEvent } from '@/lib/mpe/orchestrator/design-graph';
import { ecaToSceneOutlines } from '@/lib/mpe/adapters/eca-to-outlines';
import type { MpeProfileResult, MpeResearchResult } from '@/lib/mpe/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('MPE Design API');

export const maxDuration = 300;

interface RequestBody {
  sessionId: string;
  requirement: string;
  userNickname?: string;
  userBio?: string;
  pdfContent?: string;
  researchContext?: string;
  brandBrief?: string;
  /** Resume after org HITL */
  resumeFrom?: 'curator';
  skipHitlOrg?: boolean;
  profile?: MpeProfileResult;
  research?: MpeResearchResult;
  pauseForHitlOrg?: boolean;
  pauseForHitlLearner?: boolean;
  /** When true, also emit adapted outlines on done/hitl_learner */
  includeOutlines?: boolean;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RequestBody;
    if (!body.sessionId || !body.requirement?.trim()) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'sessionId and requirement are required');
    }

    const {
      model: languageModel,
      thinkingConfig,
    } = await resolveModelFromRequest(req, body, 'generate-classroom');

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (evt: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(evt)}\n\n`));
        };

        try {
          const { events, state } = await runMpeDesignPipeline({
            sessionId: body.sessionId,
            requirement: body.requirement,
            userNickname: body.userNickname,
            userBio: body.userBio,
            pdfContent: body.pdfContent,
            researchContext: body.researchContext,
            brandBrief: body.brandBrief,
            languageModel,
            thinkingConfig,
            skipHitlOrg: body.skipHitlOrg,
            resumeFrom: body.resumeFrom,
            profile: body.profile,
            research: body.research,
            pauseForHitlOrg: body.pauseForHitlOrg,
            pauseForHitlLearner: body.pauseForHitlLearner,
          });

          for (const evt of events) {
            emitDesignEvent(send, evt, body.includeOutlines !== false);
          }

          send({
            type: 'state',
            data: {
              phase: state.phase,
              profile: state.profile,
              research: state.research,
              conceptCore: state.conceptCore,
              eca: state.eca,
            },
          });
          controller.close();
        } catch (error) {
          log.error('MPE design failed', error);
          send({
            type: 'error',
            error: error instanceof Error ? error.message : 'MPE design failed',
          });
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    log.error('MPE design request error', error);
    return apiError(
      'INTERNAL_ERROR',
      500,
      error instanceof Error ? error.message : 'MPE design failed',
    );
  }
}

function emitDesignEvent(
  send: (evt: Record<string, unknown>) => void,
  evt: MpeDesignEvent,
  includeOutlines: boolean,
) {
  switch (evt.type) {
    case 'phase':
      send({ type: 'phase', phase: evt.phase });
      break;
    case 'profile':
      send({ type: 'profile', data: evt.data });
      break;
    case 'research':
      send({ type: 'research', data: evt.data });
      break;
    case 'hitl_org':
      send({ type: 'hitl_org', reason: evt.reason, research: evt.research });
      break;
    case 'concept':
      send({ type: 'concept', data: evt.data });
      break;
    case 'eca':
      send({
        type: 'eca',
        data: evt.data,
        ...(includeOutlines ? { outlines: ecaToSceneOutlines(evt.data) } : {}),
      });
      break;
    case 'hitl_learner':
      send({
        type: 'hitl_learner',
        eca: evt.eca,
        ...(includeOutlines ? { outlines: ecaToSceneOutlines(evt.eca) } : {}),
        languageDirective: evt.eca.languageDirective,
        courseTitle: evt.eca.title,
      });
      break;
    case 'done':
      send({
        type: 'done',
        eca: evt.eca,
        ...(includeOutlines ? { outlines: ecaToSceneOutlines(evt.eca) } : {}),
        languageDirective: evt.eca.languageDirective,
        courseTitle: evt.eca.title,
      });
      break;
    case 'error':
      send({ type: 'error', error: evt.error });
      break;
  }
}
