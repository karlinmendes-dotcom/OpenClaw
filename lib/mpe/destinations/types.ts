/**
 * Corporate Knowledge Destinations — what the org needs transferred,
 * not freeform chat prompts. The learning path is personalized by Cerebro MPE.
 */

export type DestinationOwner =
  | 'rrhh'
  | 'seguridad'
  | 'operaciones'
  | 'calidad'
  | 'comercial'
  | 'tecnologia';

export interface KnowledgeDestination {
  id: string;
  /** Short scannable title */
  title: string;
  /** One-line why this destination exists */
  summary: string;
  /** Operational problem the destination solves */
  operationalProblem: string;
  /** Evidence / policy / SOP references (organizational) */
  evidenceRefs: string[];
  /** Observable transfer criteria (what success looks like on the job) */
  transferCriteria: string[];
  owner: DestinationOwner;
  /** Department label for UI */
  ownerLabel: string;
  /** Prompt seed sent to MPE as the learning requirement */
  requirementPrompt: string;
  /** Optional tags for filtering */
  tags?: string[];
  /** Soft priority for ordering (higher first) */
  priority?: number;
  /** Existing classroom to open instead of generating a new one */
  classroomId?: string;
  /** Brand DNA hydrated from LearningPathRecord when generating from catalog */
  brandProfile?: import('@/lib/types/brand').BrandProfile;
  /** Authoring corpus text (for brand re-extract / context) */
  authoringExtractedText?: string;
}
