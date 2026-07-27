import 'server-only';

import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import {
  COLLECTIONS,
  type ClientKnowledgeSource,
  type ClientRecord,
  type LearningPathRecord,
  type PathIntakeRecord,
  type UserRecord,
} from '@/lib/firebase/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('LearningContext');

const MAX_MERGED_CHARS = 80_000;

export interface LearningContextParts {
  profile?: string;
  intake?: string;
  intakeExtract?: string;
  pathBrief?: string;
  evidenceRefs?: string[];
  transferCriteria?: string[];
  operationalProblem?: string;
  knowledge?: Array<{ title: string; text: string }>;
}

export function formatLearningContextParts(parts: LearningContextParts): string {
  const blocks: string[] = [];

  if (parts.profile?.trim()) {
    blocks.push(`## Path authoring context\n\n${parts.profile.trim()}`);
  }
  if (parts.intake?.trim()) {
    blocks.push(`## Path authoring notes\n\n${parts.intake.trim()}`);
  }
  if (parts.intakeExtract?.trim()) {
    blocks.push(`## Authoring documents (extracted)\n\n${parts.intakeExtract.trim()}`);
  }
  if (parts.pathBrief?.trim()) {
    blocks.push(`## Learning path brief\n\n${parts.pathBrief.trim()}`);
  }
  if (parts.operationalProblem?.trim()) {
    blocks.push(`## Operational problem\n\n${parts.operationalProblem.trim()}`);
  }
  if (parts.evidenceRefs?.length) {
    blocks.push(
      `## Evidence / SOP references\n\n${parts.evidenceRefs.map((r) => `- ${r}`).join('\n')}`,
    );
  }
  if (parts.transferCriteria?.length) {
    blocks.push(
      `## Transfer criteria\n\n${parts.transferCriteria.map((c) => `- ${c}`).join('\n')}`,
    );
  }
  if (parts.knowledge?.length) {
    const knowledgeText = parts.knowledge
      .map((d) => `### ${d.title || 'Document'}\n\n${d.text}`)
      .join('\n\n');
    blocks.push(`## Client knowledge source\n\n${knowledgeText}`);
  }

  const merged = blocks.join('\n\n---\n\n');
  if (merged.length <= MAX_MERGED_CHARS) return merged;
  return `${merged.slice(0, MAX_MERGED_CHARS - 20)}\n\n…[truncated]`;
}

export async function fetchClientKnowledgeDocuments(
  source: ClientKnowledgeSource | undefined | null,
): Promise<Array<{ title: string; text: string }>> {
  if (!source || source.type === 'none') return [];

  try {
    if (source.type === 'http' && source.endpoint) {
      const res = await fetch(source.endpoint, {
        signal: AbortSignal.timeout(15_000),
        headers: { Accept: 'application/json, text/plain' },
      });
      if (!res.ok) {
        log.warn(`Knowledge HTTP ${res.status} from ${source.endpoint}`);
        return [];
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as {
          documents?: Array<{ title?: string; text?: string }>;
          text?: string;
        };
        if (Array.isArray(data.documents)) {
          return data.documents
            .filter((d) => d?.text)
            .map((d) => ({ title: d.title || source.label || 'Document', text: String(d.text) }));
        }
        if (typeof data.text === 'string') {
          return [{ title: source.label || 'Knowledge', text: data.text }];
        }
      }
      const text = await res.text();
      if (text.trim()) return [{ title: source.label || 'Knowledge', text }];
      return [];
    }

    if (source.type === 'gcs' && source.prefix) {
      const storage = getAdminStorage();
      if (!storage) return [];
      const [files] = await storage.bucket().getFiles({
        prefix: source.prefix.replace(/\/?$/, '/'),
        maxResults: 20,
      });
      const docs: Array<{ title: string; text: string }> = [];
      for (const file of files) {
        if (file.name.endsWith('/')) continue;
        const ext = file.name.toLowerCase();
        if (!ext.endsWith('.txt') && !ext.endsWith('.md') && !ext.endsWith('.json')) continue;
        const [buf] = await file.download();
        const raw = buf.toString('utf8');
        if (ext.endsWith('.json')) {
          try {
            const parsed = JSON.parse(raw) as {
              documents?: Array<{ title?: string; text?: string }>;
              text?: string;
            };
            if (Array.isArray(parsed.documents)) {
              for (const d of parsed.documents) {
                if (d?.text) docs.push({ title: d.title || file.name, text: String(d.text) });
              }
              continue;
            }
            if (typeof parsed.text === 'string') {
              docs.push({ title: file.name, text: parsed.text });
              continue;
            }
          } catch {
            /* treat as text */
          }
        }
        docs.push({ title: file.name.split('/').pop() || file.name, text: raw });
      }
      return docs;
    }
  } catch (error) {
    log.warn('Failed to fetch client knowledge:', error);
  }
  return [];
}

export async function buildLearningContext(args: {
  user?: UserRecord | null;
  path?: LearningPathRecord | null;
  intake?: PathIntakeRecord | null;
  client?: ClientRecord | null;
  profileOverride?: string;
}): Promise<string> {
  const knowledge = await fetchClientKnowledgeDocuments(args.client?.knowledgeSource);
  // Prefer path-level authoring context (admin). Legacy per-learner intake is
  // only a fallback for older records.
  const authoringNotes =
    args.path?.authoringContext?.trim() || args.intake?.contextText || undefined;
  const authoringExtract =
    args.path?.authoringExtractedText?.trim() || args.intake?.extractedText || undefined;
  return formatLearningContextParts({
    profile: args.profileOverride ?? args.user?.learningContext,
    intake: authoringNotes,
    intakeExtract: authoringExtract,
    pathBrief: args.path?.requirementPrompt,
    operationalProblem: args.path?.operationalProblem,
    evidenceRefs: args.path?.evidenceRefs,
    transferCriteria: args.path?.transferCriteria,
    knowledge,
  });
}

export async function loadUserRecord(uid: string): Promise<UserRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection(COLLECTIONS.users).doc(uid).get();
  return snap.exists ? (snap.data() as UserRecord) : null;
}

export async function loadClientRecord(clientId: string): Promise<ClientRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection(COLLECTIONS.clients).doc(clientId).get();
  return snap.exists ? (snap.data() as ClientRecord) : null;
}

export async function loadLearningPath(pathId: string): Promise<LearningPathRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection(COLLECTIONS.learningPaths).doc(pathId).get();
  return snap.exists ? (snap.data() as LearningPathRecord) : null;
}

export async function loadPathIntake(
  uid: string,
  pathId: string,
): Promise<PathIntakeRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const id = `${uid}_${pathId}`;
  const snap = await db.collection(COLLECTIONS.pathIntakes).doc(id).get();
  return snap.exists ? (snap.data() as PathIntakeRecord) : null;
}
