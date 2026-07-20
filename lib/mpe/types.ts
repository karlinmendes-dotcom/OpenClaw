/**
 * Cerebro MPE — core types for transfer-centered learning design.
 * Unit of design is the ECA (Experiencia de Competencia Aplicada), not a generic course.
 */

export type MpeLayer = 'panoramica' | 'conceptual' | 'focal' | 'integrativa';

export type MpePhase =
  | 'idle'
  | 'profiling'
  | 'researching'
  | 'hitl_org'
  | 'curating'
  | 'designing'
  | 'hitl_learner'
  | 'adapting'
  | 'materializing'
  | 'simulating'
  | 'evaluating'
  | 'auditing'
  | 'done'
  | 'error';

export type MpeGranularity = 'micro' | 'standard' | 'deep';

export type MpeCognitiveLoad = 'low' | 'medium' | 'high';

/** Agent 2 output — competence gap diagnosis. */
export interface MpeProfileResult {
  competenceGap: string;
  cognitiveLoad: MpeCognitiveLoad;
  recommendedGranularity: MpeGranularity;
  observableSignals: string[];
  organizationalGoal?: string;
  restrictions: string[];
}

export interface MpeEvidenceItem {
  id: string;
  title: string;
  source: string;
  extract: string;
  /** true when compliance / safety / ethics requires human pause */
  criticalValidation?: boolean;
  url?: string;
}

/** Agent 3 output. */
export interface MpeResearchResult {
  evidence: MpeEvidenceItem[];
  adversarialNotes: string[];
  requiresHitlOrg: boolean;
  hitlReason?: string;
  researchContext: string;
}

/** Agent 4 output — teachable conceptual core. */
export interface MpeConceptCore {
  mentalModels: string[];
  vitalKnowledge: string[];
  causalRelations: string[];
  discrepancies: string[];
  conceptualBridges: string[];
}

export interface MpeLayerPlan {
  layer: MpeLayer;
  purpose: string;
  transferJustification: string;
  validationCriteria: string[];
  evidenceIds: string[];
  /** Scene intents that will be adapted to SceneOutline[] */
  scenes: MpeSceneIntent[];
}

export interface MpeSceneIntent {
  id: string;
  title: string;
  description: string;
  keyPoints: string[];
  preferredType: 'slide' | 'quiz' | 'interactive' | 'pbl';
  widgetType?:
    | 'simulation'
    | 'diagram'
    | 'code'
    | 'game'
    | 'visualization3d'
    | 'procedural-skill';
  fluxAmbiguity?: string;
  estimatedDuration?: number;
}

export interface MpeInterventionRule {
  trigger: string;
  tutorAction: string;
  layer?: MpeLayer;
}

/** Agent 5 output — ECA blueprint. */
export interface MpeEca {
  id: string;
  title: string;
  languageDirective: string;
  operationalProblem: string;
  evidenceIds: string[];
  comprehensionCriteria: string[];
  applicationCriteria: string[];
  profile: MpeProfileResult;
  conceptCore: MpeConceptCore;
  layers: MpeLayerPlan[];
  interventionRules: MpeInterventionRule[];
  tutorRoles: Array<{
    id: string;
    name: string;
    role: 'guide' | 'challenger' | 'coach';
    persona: string;
  }>;
}

/** Agent 7 output. */
export interface MpeDomainVerdict {
  layer: MpeLayer | 'overall';
  mastered: boolean;
  score: number;
  notes: string;
  recoveryScheduledAt?: number;
}

/** Agent 8 stub output. */
export interface MpeTransferReport {
  ecaId: string;
  summary: string;
  impactCorrelates: string[];
  pilotReady: boolean;
  generatedAt: number;
}

export interface MpeDesignState {
  sessionId: string;
  phase: MpePhase;
  requirement: string;
  userNickname?: string;
  userBio?: string;
  pdfContent?: string;
  researchContext?: string;
  profile?: MpeProfileResult;
  research?: MpeResearchResult;
  conceptCore?: MpeConceptCore;
  eca?: MpeEca;
  hitlOrgResolved?: boolean;
  hitlLearnerResolved?: boolean;
  error?: string;
}
