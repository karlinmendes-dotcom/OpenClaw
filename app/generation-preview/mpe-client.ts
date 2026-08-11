/**
 * Client helper: run Cerebro MPE design SSE and collect results.
 */

import type { SceneOutline } from '@/lib/types/generation';
import type { MpeEca, MpeProfileResult, MpeResearchResult } from '@/lib/mpe/types';

export type MpeClientDesignResult =
  | {
      status: 'hitl_org';
      reason: string;
      profile?: MpeProfileResult;
      research: MpeResearchResult;
    }
  | {
      status: 'hitl_learner' | 'done';
      eca: MpeEca;
      outlines: SceneOutline[];
      languageDirective: string;
      courseTitle: string;
      profile?: MpeProfileResult;
      research?: MpeResearchResult;
    };

export async function runMpeDesignClient(input: {
  sessionId: string;
  requirement: string;
  userNickname?: string;
  userBio?: string;
  pdfContent?: string;
  researchContext?: string;
  headers: HeadersInit;
  signal?: AbortSignal;
  resumeFrom?: 'curator';
  skipHitlOrg?: boolean;
  profile?: MpeProfileResult;
  research?: MpeResearchResult;
  bodyExtras?: Record<string, unknown>;
}): Promise<MpeClientDesignResult> {
  const res = await fetch('/api/generate/mpe-design', {
    method: 'POST',
    headers: input.headers,
    signal: input.signal,
    body: JSON.stringify({
      sessionId: input.sessionId,
      requirement: input.requirement,
      userNickname: input.userNickname,
      userBio: input.userBio,
      pdfContent: input.pdfContent,
      researchContext: input.researchContext,
      resumeFrom: input.resumeFrom,
      skipHitlOrg: input.skipHitlOrg ?? true,
      profile: input.profile,
      research: input.research,
      includeOutlines: true,
      // Org evidence verification UI is disabled for learning-path creation.
      pauseForHitlOrg: false,
      pauseForHitlLearner: true,
      ...input.bodyExtras,
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'MPE design failed');
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('MPE stream not readable');

  const decoder = new TextDecoder();
  let buffer = '';
  let profile: MpeProfileResult | undefined;
  let research: MpeResearchResult | undefined;
  let eca: MpeEca | undefined;
  let outlines: SceneOutline[] = [];
  let languageDirective = '';
  let courseTitle = '';
  let hitlOrg: { reason: string; research: MpeResearchResult } | null = null;
  let terminal: 'hitl_learner' | 'done' | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      try {
        const evt = JSON.parse(line.slice(6));
        if (evt.type === 'profile') profile = evt.data;
        else if (evt.type === 'research') research = evt.data;
        else if (evt.type === 'hitl_org') {
          hitlOrg = { reason: evt.reason, research: evt.research };
        } else if (evt.type === 'eca') {
          eca = evt.data;
          if (evt.outlines) outlines = evt.outlines;
        } else if (evt.type === 'hitl_learner') {
          eca = evt.eca;
          if (evt.outlines) outlines = evt.outlines;
          languageDirective = evt.languageDirective || eca?.languageDirective || '';
          courseTitle = evt.courseTitle || eca?.title || '';
          terminal = 'hitl_learner';
        } else if (evt.type === 'done') {
          eca = evt.eca;
          if (evt.outlines) outlines = evt.outlines;
          languageDirective = evt.languageDirective || eca?.languageDirective || '';
          courseTitle = evt.courseTitle || eca?.title || '';
          terminal = 'done';
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'MPE design error');
        }
      } catch (err) {
        if (err instanceof SyntaxError) continue;
        throw err;
      }
    }
    if (done) break;
  }

  if (hitlOrg && !terminal) {
    return {
      status: 'hitl_org',
      reason: hitlOrg.reason,
      profile,
      research: hitlOrg.research,
    };
  }

  if (!eca || outlines.length === 0) {
    throw new Error('MPE design produced no ECA/outlines');
  }

  return {
    status: terminal || 'hitl_learner',
    eca,
    outlines,
    languageDirective:
      languageDirective || eca.languageDirective || 'Teach in the language of the user requirement.',
    courseTitle: courseTitle || eca.title,
    profile,
    research,
  };
}
