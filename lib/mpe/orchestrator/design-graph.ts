/**
 * Cerebro MPE design orchestrator (agents 1–5).
 * LangGraph-style state machine with HITL pause points.
 */

import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import type { LanguageModel } from 'ai';
import type { ThinkingConfig } from '@/lib/ai/llm';
import type {
  MpeConceptCore,
  MpeDesignState,
  MpeEca,
  MpePhase,
  MpeProfileResult,
  MpeResearchResult,
} from '@/lib/mpe/types';
import {
  runCuratorAgent,
  runDesignerAgent,
  runInvestigatorAgent,
  runProfilerAgent,
} from '@/lib/mpe/agents/design-agents';
import { createLogger } from '@/lib/logger';

const log = createLogger('MPEOrchestrator');

export type MpeDesignEvent =
  | { type: 'phase'; phase: MpePhase }
  | { type: 'profile'; data: MpeProfileResult }
  | { type: 'research'; data: MpeResearchResult }
  | { type: 'hitl_org'; reason: string; research: MpeResearchResult }
  | { type: 'concept'; data: MpeConceptCore }
  | { type: 'eca'; data: MpeEca }
  | { type: 'hitl_learner'; eca: MpeEca }
  | { type: 'done'; eca: MpeEca }
  | { type: 'error'; error: string };

const MpeState = Annotation.Root({
  sessionId: Annotation<string>,
  requirement: Annotation<string>,
  userNickname: Annotation<string | undefined>,
  userBio: Annotation<string | undefined>,
  pdfContent: Annotation<string | undefined>,
  researchContext: Annotation<string | undefined>,
  languageModel: Annotation<LanguageModel>,
  thinkingConfig: Annotation<ThinkingConfig | null>,
  skipHitlOrg: Annotation<boolean>,
  /** When true, stop after research if HITL org is required (default). */
  pauseForHitlOrg: Annotation<boolean>,
  /** When true, emit learner HITL and stop before "done". */
  pauseForHitlLearner: Annotation<boolean>,
  profile: Annotation<MpeProfileResult | null>,
  research: Annotation<MpeResearchResult | null>,
  conceptCore: Annotation<MpeConceptCore | null>,
  eca: Annotation<MpeEca | null>,
  phase: Annotation<MpePhase>,
  error: Annotation<string | null>,
  events: Annotation<MpeDesignEvent[]>({
    reducer: (prev, update) => [...prev, ...update],
    default: () => [],
  }),
});

type MpeStateType = typeof MpeState.State;

async function profilerNode(state: MpeStateType): Promise<Partial<MpeStateType>> {
  log.info(`[${state.sessionId}] profiling`);
  const profile = await runProfilerAgent(
    {
      requirement: state.requirement,
      userNickname: state.userNickname,
      userBio: state.userBio,
      pdfContent: state.pdfContent,
      researchContext: state.researchContext,
    },
    state.languageModel,
    state.thinkingConfig,
  );
  return {
    phase: 'profiling',
    profile,
    events: [{ type: 'phase', phase: 'profiling' }, { type: 'profile', data: profile }],
  };
}

async function investigatorNode(state: MpeStateType): Promise<Partial<MpeStateType>> {
  log.info(`[${state.sessionId}] researching`);
  if (!state.profile) {
    return { phase: 'error', error: 'Missing profile', events: [{ type: 'error', error: 'Missing profile' }] };
  }
  const research = await runInvestigatorAgent(
    {
      requirement: state.requirement,
      profile: state.profile,
      pdfContent: state.pdfContent,
      researchContext: state.researchContext,
    },
    state.languageModel,
    state.thinkingConfig,
  );
  const events: MpeDesignEvent[] = [
    { type: 'phase', phase: 'researching' },
    { type: 'research', data: research },
  ];
  if (research.requiresHitlOrg && state.pauseForHitlOrg && !state.skipHitlOrg) {
    events.push({
      type: 'hitl_org',
      reason: research.hitlReason || 'Validación organizacional requerida',
      research,
    });
    return { phase: 'hitl_org', research, events };
  }
  return { phase: 'researching', research, events };
}

async function curatorNode(state: MpeStateType): Promise<Partial<MpeStateType>> {
  log.info(`[${state.sessionId}] curating`);
  if (!state.profile || !state.research) {
    return {
      phase: 'error',
      error: 'Missing profile/research',
      events: [{ type: 'error', error: 'Missing profile/research' }],
    };
  }
  const conceptCore = await runCuratorAgent(
    {
      requirement: state.requirement,
      profile: state.profile,
      research: state.research,
    },
    state.languageModel,
    state.thinkingConfig,
  );
  return {
    phase: 'curating',
    conceptCore,
    events: [{ type: 'phase', phase: 'curating' }, { type: 'concept', data: conceptCore }],
  };
}

async function designerNode(state: MpeStateType): Promise<Partial<MpeStateType>> {
  log.info(`[${state.sessionId}] designing ECA`);
  if (!state.profile || !state.research || !state.conceptCore) {
    return {
      phase: 'error',
      error: 'Missing design inputs',
      events: [{ type: 'error', error: 'Missing design inputs' }],
    };
  }
  const eca = await runDesignerAgent(
    {
      requirement: state.requirement,
      profile: state.profile,
      research: state.research,
      conceptCore: state.conceptCore,
    },
    state.languageModel,
    state.thinkingConfig,
  );
  const events: MpeDesignEvent[] = [
    { type: 'phase', phase: 'designing' },
    { type: 'eca', data: eca },
  ];
  if (state.pauseForHitlLearner) {
    events.push({ type: 'hitl_learner', eca });
    return { phase: 'hitl_learner', eca, events };
  }
  events.push({ type: 'done', eca });
  return { phase: 'done', eca, events };
}

function routeAfterResearch(state: MpeStateType): string {
  if (state.phase === 'error') return END;
  if (state.phase === 'hitl_org') return END;
  return 'curator';
}

function routeAfterDesigner(state: MpeStateType): string {
  return END;
}

export function createMpeDesignGraph() {
  return new StateGraph(MpeState)
    .addNode('profiler', profilerNode)
    .addNode('investigator', investigatorNode)
    .addNode('curator', curatorNode)
    .addNode('designer', designerNode)
    .addEdge(START, 'profiler')
    .addEdge('profiler', 'investigator')
    .addConditionalEdges('investigator', routeAfterResearch, {
      curator: 'curator',
      [END]: END,
    })
    .addEdge('curator', 'designer')
    .addConditionalEdges('designer', routeAfterDesigner, {
      [END]: END,
    })
    .compile();
}

export async function runMpeDesignPipeline(input: {
  sessionId: string;
  requirement: string;
  userNickname?: string;
  userBio?: string;
  pdfContent?: string;
  researchContext?: string;
  languageModel: LanguageModel;
  thinkingConfig?: ThinkingConfig | null;
  /** Resume after org HITL — skip pause even if research asks for it. */
  skipHitlOrg?: boolean;
  /** Resume from curated state (post org HITL). */
  resumeFrom?: 'curator';
  profile?: MpeProfileResult;
  research?: MpeResearchResult;
  pauseForHitlOrg?: boolean;
  pauseForHitlLearner?: boolean;
}): Promise<{ state: MpeDesignState; events: MpeDesignEvent[] }> {
  const graph = createMpeDesignGraph();

  if (input.resumeFrom === 'curator') {
    if (!input.profile || !input.research) {
      throw new Error('resumeFrom=curator requires profile and research');
    }
    const partial = await graph.invoke({
      sessionId: input.sessionId,
      requirement: input.requirement,
      userNickname: input.userNickname,
      userBio: input.userBio,
      pdfContent: input.pdfContent,
      researchContext: input.researchContext,
      languageModel: input.languageModel,
      thinkingConfig: input.thinkingConfig ?? null,
      skipHitlOrg: true,
      pauseForHitlOrg: false,
      pauseForHitlLearner: input.pauseForHitlLearner ?? true,
      profile: input.profile,
      research: input.research,
      conceptCore: null,
      eca: null,
      phase: 'researching',
      error: null,
      events: [],
    } satisfies MpeStateType);

    // When resuming, start at curator by invoking nodes manually to avoid re-running profiler.
    // The compiled graph always starts at profiler — so for resume we call curator+designer directly.
    const curatorResult = await curatorNode({
      ...partial,
      profile: input.profile,
      research: input.research,
      skipHitlOrg: true,
      pauseForHitlOrg: false,
      pauseForHitlLearner: input.pauseForHitlLearner ?? true,
    } as MpeStateType);
    const afterCurator = { ...partial, ...curatorResult, events: curatorResult.events || [] };
    const designerResult = await designerNode({
      ...afterCurator,
      conceptCore: curatorResult.conceptCore ?? null,
    } as MpeStateType);
    const events = [...(curatorResult.events || []), ...(designerResult.events || [])];
    const eca = designerResult.eca ?? null;
    return {
      events,
      state: {
        sessionId: input.sessionId,
        phase: (designerResult.phase as MpePhase) || 'hitl_learner',
        requirement: input.requirement,
        userNickname: input.userNickname,
        userBio: input.userBio,
        pdfContent: input.pdfContent,
        researchContext: input.researchContext,
        profile: input.profile,
        research: input.research,
        conceptCore: curatorResult.conceptCore ?? undefined,
        eca: eca ?? undefined,
        hitlOrgResolved: true,
        hitlLearnerResolved: false,
      },
    };
  }

  const result = await graph.invoke({
    sessionId: input.sessionId,
    requirement: input.requirement,
    userNickname: input.userNickname,
    userBio: input.userBio,
    pdfContent: input.pdfContent,
    researchContext: input.researchContext,
    languageModel: input.languageModel,
    thinkingConfig: input.thinkingConfig ?? null,
    skipHitlOrg: input.skipHitlOrg ?? false,
    pauseForHitlOrg: input.pauseForHitlOrg ?? true,
    pauseForHitlLearner: input.pauseForHitlLearner ?? true,
    profile: null,
    research: null,
    conceptCore: null,
    eca: null,
    phase: 'idle',
    error: null,
    events: [],
  } satisfies MpeStateType);

  return {
    events: result.events,
    state: {
      sessionId: input.sessionId,
      phase: result.phase,
      requirement: input.requirement,
      userNickname: input.userNickname,
      userBio: input.userBio,
      pdfContent: input.pdfContent,
      researchContext: input.researchContext,
      profile: result.profile ?? undefined,
      research: result.research ?? undefined,
      conceptCore: result.conceptCore ?? undefined,
      eca: result.eca ?? undefined,
      hitlOrgResolved: input.skipHitlOrg || result.phase !== 'hitl_org',
      hitlLearnerResolved: false,
      error: result.error ?? undefined,
    },
  };
}
