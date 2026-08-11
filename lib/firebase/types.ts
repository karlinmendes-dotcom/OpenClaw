/**
 * Multi-tenant data model.
 *
 * Hierarchy: platform → client (tenant) → group → user.
 * Learning paths live at platform level and become visible to a learner only
 * through an assignment that targets their client, one of their groups, or
 * the user directly.
 */

/**
 * Roles are stored as Firebase custom claims so they can be checked inside
 * Firestore/Storage rules without an extra read.
 *
 * - `platform_admin`: master tenant. Sees every client, owns the path library.
 * - `client_admin`: administers one client — groups, users, assignments.
 * - `manager`: reads dashboards for their groups, cannot mutate the catalog.
 * - `learner`: final user. Sees only assigned paths and their own scorecard.
 */
export type UserRole = 'platform_admin' | 'client_admin' | 'manager' | 'learner';

export const USER_ROLES: readonly UserRole[] = [
  'platform_admin',
  'client_admin',
  'manager',
  'learner',
] as const;

/** Custom claims attached to every authenticated user. */
export interface AriadnaClaims {
  role: UserRole;
  /** Tenant the user belongs to. Absent only for `platform_admin`. */
  clientId?: string;
  /** Groups the user belongs to, denormalized into the token for rule checks. */
  groupIds?: string[];
}

/** Shape returned to the app once a session cookie has been verified. */
export interface SessionUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  role: UserRole;
  clientId: string | null;
  groupIds: string[];
}

export interface ClientRecord {
  id: string;
  name: string;
  /** URL-safe short name, unique across the platform. */
  slug: string;
  status: 'active' | 'suspended';
  /** Optional per-tenant branding overrides. */
  branding?: {
    logoUrl?: string;
    primaryColor?: string;
  };
  /**
   * Optional external knowledge source (HTTP JSON or GCS prefix) merged into
   * learning context when building paths / personalizing playback.
   */
  knowledgeSource?: ClientKnowledgeSource;
  createdAt: number;
  updatedAt: number;
}

export type ClientKnowledgeSourceType = 'none' | 'http' | 'gcs';

export interface ClientKnowledgeSource {
  type: ClientKnowledgeSourceType;
  /** HTTP endpoint returning JSON `{ documents: [{ title, text }] }` or plain text. */
  endpoint?: string;
  /** GCS / Firebase Storage prefix under the project bucket. */
  prefix?: string;
  label?: string;
}

export interface GroupRecord {
  id: string;
  clientId: string;
  name: string;
  description?: string;
  /** UIDs of managers who read this group's dashboard. */
  managerUids: string[];
  createdAt: number;
  updatedAt: number;
}

export interface UserRecord {
  /** Mirrors the Firebase Auth uid. */
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  role: UserRole;
  clientId: string | null;
  groupIds: string[];
  status: 'active' | 'disabled';
  /** Long-form learning context (replaces short local bio for personalization). */
  learningContext?: string;
  learningContextUpdatedAt?: number;
  createdAt: number;
  updatedAt: number;
  lastLoginAt?: number;
}

/** @deprecated Learner-keyed intakes; authoring context lives on LearningPathRecord. */
export interface PathIntakeRecord {
  /** `${uid}_${pathId}` */
  id: string;
  uid: string;
  pathId: string;
  clientId: string;
  /** Free-form context for this path (long text). */
  contextText: string;
  /** Storage object paths under clients/{clientId}/intakes/... */
  filePaths: string[];
  /** Extracted text snippets from uploaded docs (server-side). */
  extractedText?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * A learning path is the admin-managed version of what used to be a hardcoded
 * knowledge destination. Its `requirementPrompt` still seeds MPE generation.
 */
export interface LearningPathRecord {
  id: string;
  title: string;
  summary: string;
  operationalProblem: string;
  evidenceRefs: string[];
  transferCriteria: string[];
  owner: string;
  ownerLabel: string;
  requirementPrompt: string;
  tags: string[];
  priority: number;
  status: 'draft' | 'published' | 'archived';
  /**
   * Owning tenant, or `null` for paths authored by the master tenant and
   * offered to every client.
   */
  clientId: string | null;
  /**
   * Admin-authored operational context for this path (roles, SOPs, risks,
   * transfer goals). Used when generating/refining the classroom — not filled
   * by learners.
   */
  authoringContext?: string;
  /** Storage object paths for admin-uploaded authoring documents. */
  authoringFilePaths?: string[];
  /** Extracted text from authoring documents. */
  authoringExtractedText?: string;
  /** Brand / visual identity extracted from authoring or generation uploads. */
  brandProfile?: import('@/lib/types/brand').BrandProfile;
  /** When set, opening this path loads an existing classroom instead of generating. */
  classroomId?: string;
  /** Storage path of the pre-generated classroom package, when packaged. */
  packagePath?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

/** Who a path is visible to. Evaluated as a union across all assignments. */
export interface PathAssignmentRecord {
  id: string;
  pathId: string;
  clientId: string;
  /** `client` targets everyone in the tenant. */
  scope: 'client' | 'group' | 'user';
  /** Required when scope is `group`. */
  groupId?: string;
  /** Required when scope is `user`. */
  uid?: string;
  /** Learners see the path but completion is not required. */
  mandatory: boolean;
  dueAt?: number;
  assignedBy: string;
  createdAt: number;
}

/** Per-criterion mastery, produced by the scorecard agent. */
export interface CriterionScore {
  criterion: string;
  /** 0–100 mastery estimate. */
  score: number;
  evidenceCount: number;
  lastEvidenceAt?: number;
}

export interface ScorecardRecord {
  /** `${uid}_${pathId}` — one scorecard per learner per path. */
  id: string;
  uid: string;
  clientId: string;
  pathId: string;
  groupIds: string[];
  status: 'not_started' | 'in_progress' | 'completed';
  /** 0–100 weighted roll-up of `criteria`. */
  overallScore: number;
  /** 0–100 share of the path's scenes completed. */
  progress: number;
  criteria: CriterionScore[];
  occEventCount: number;
  timeSpentMs: number;
  /** Rule/LLM-generated insights for dashboards. */
  insights?: string[];
  quizSummary?: {
    attempted: number;
    correct: number;
    averageScore: number;
  };
  startedAt?: number;
  completedAt?: number;
  updatedAt: number;
}

/** Tenancy envelope for OCC events persisted to Firestore. */
export interface OccEventRecord {
  id: string;
  uid: string;
  clientId: string;
  pathId: string;
  classroomId?: string;
  groupIds: string[];
  createdAt: number;
  /** Original client OCC payload (sessionId, type, phase, …). */
  payload: Record<string, unknown>;
}

/** Firestore collection names, centralized to avoid typo drift. */
export const COLLECTIONS = {
  clients: 'clients',
  groups: 'groups',
  users: 'users',
  learningPaths: 'learningPaths',
  pathAssignments: 'pathAssignments',
  scorecards: 'scorecards',
  occEvents: 'occEvents',
  pathIntakes: 'pathIntakes',
} as const;

/** Soft caps for learning context textareas. */
export const LEARNING_CONTEXT_MAX_CHARS = 12_000;
export const NICKNAME_MAX_CHARS = 80;
