import 'server-only';

import { requireAdminAuth, requireAdminDb } from './admin';
import {
  COLLECTIONS,
  type ClientRecord,
  type GroupRecord,
  type LearningPathRecord,
  type PathAssignmentRecord,
  type SessionUser,
  type UserRecord,
  type UserRole,
} from './types';
import { canAdministerClient, canEditLearningPath, isPlatformAdmin } from './roles';
import { setUserClaims } from './session';

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export async function listClients(user: SessionUser): Promise<ClientRecord[]> {
  const db = requireAdminDb();
  if (isPlatformAdmin(user)) {
    const snap = await db.collection(COLLECTIONS.clients).get();
    return snap.docs
      .map((d) => d.data() as ClientRecord)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  if (!user.clientId) return [];
  const doc = await db.collection(COLLECTIONS.clients).doc(user.clientId).get();
  return doc.exists ? [doc.data() as ClientRecord] : [];
}

export async function createClient(
  user: SessionUser,
  input: { name: string; slug?: string },
): Promise<ClientRecord> {
  if (!isPlatformAdmin(user)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const now = Date.now();
  const ref = db.collection(COLLECTIONS.clients).doc();
  const record: ClientRecord = {
    id: ref.id,
    name: input.name.trim(),
    slug: (input.slug?.trim() || slugify(input.name)) || ref.id,
    status: 'active',
    knowledgeSource: { type: 'none' },
    createdAt: now,
    updatedAt: now,
  };
  await ref.set(record);
  return record;
}

export async function updateClient(
  user: SessionUser,
  clientId: string,
  input: {
    name?: string;
    knowledgeSource?: ClientRecord['knowledgeSource'];
  },
): Promise<ClientRecord> {
  if (!isPlatformAdmin(user) && !canAdministerClient(user, clientId)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const ref = db.collection(COLLECTIONS.clients).doc(clientId);
  const snap = await ref.get();
  if (!snap.exists) {
    const error = new Error('Not found');
    error.name = 'NotFoundError';
    throw error;
  }
  const existing = snap.data() as ClientRecord;
  const updates: Partial<ClientRecord> = { updatedAt: Date.now() };
  if (typeof input.name === 'string' && input.name.trim()) {
    updates.name = input.name.trim();
  }
  if (input.knowledgeSource) {
    updates.knowledgeSource = {
      type: input.knowledgeSource.type || 'none',
      ...(input.knowledgeSource.endpoint
        ? { endpoint: input.knowledgeSource.endpoint.trim() }
        : {}),
      ...(input.knowledgeSource.prefix ? { prefix: input.knowledgeSource.prefix.trim() } : {}),
      ...(input.knowledgeSource.label ? { label: input.knowledgeSource.label.trim() } : {}),
    };
  }
  await ref.set(updates, { merge: true });
  return { ...existing, ...updates };
}

export async function listGroups(user: SessionUser, clientId: string): Promise<GroupRecord[]> {
  if (!canAdministerClient(user, clientId) && user.clientId !== clientId) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const snap = await db.collection(COLLECTIONS.groups).where('clientId', '==', clientId).get();
  return snap.docs
    .map((d) => d.data() as GroupRecord)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createGroup(
  user: SessionUser,
  input: { clientId: string; name: string; description?: string },
): Promise<GroupRecord> {
  if (!canAdministerClient(user, input.clientId)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const now = Date.now();
  const ref = db.collection(COLLECTIONS.groups).doc();
  const record: GroupRecord = {
    id: ref.id,
    clientId: input.clientId,
    name: input.name.trim(),
    managerUids: [],
    createdAt: now,
    updatedAt: now,
  };
  const description = input.description?.trim();
  if (description) record.description = description;
  await ref.set(record);
  return record;
}

export async function listUsersForClient(
  user: SessionUser,
  clientId: string,
): Promise<UserRecord[]> {
  if (!canAdministerClient(user, clientId)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const snap = await db.collection(COLLECTIONS.users).where('clientId', '==', clientId).get();
  return snap.docs.map((d) => d.data() as UserRecord);
}

export async function listAllUsers(user: SessionUser): Promise<UserRecord[]> {
  if (!isPlatformAdmin(user)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const snap = await db.collection(COLLECTIONS.users).get();
  return snap.docs
    .map((d) => d.data() as UserRecord)
    .sort((a, b) => (a.email ?? '').localeCompare(b.email ?? ''));
}

export async function createUserAccount(
  actor: SessionUser,
  input: {
    email: string;
    password: string;
    displayName?: string;
    role?: UserRole;
    clientId?: string | null;
    groupIds?: string[];
  },
): Promise<UserRecord> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  if (!email || password.length < 6) {
    throw Object.assign(new Error('email and password (min 6) are required'), {
      name: 'ValidationError',
    });
  }

  const role: UserRole = input.role ?? 'learner';
  if (role === 'platform_admin' && !isPlatformAdmin(actor)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }

  let clientId: string | null =
    role === 'platform_admin' ? null : (input.clientId ?? actor.clientId ?? null);

  if (!isPlatformAdmin(actor)) {
    if (!actor.clientId || (clientId && clientId !== actor.clientId)) {
      const error = new Error('Forbidden');
      error.name = 'ForbiddenError';
      throw error;
    }
    clientId = actor.clientId;
  }

  if (role !== 'platform_admin' && !clientId) {
    throw Object.assign(new Error('clientId is required for this role'), {
      name: 'ValidationError',
    });
  }

  if (clientId && !canAdministerClient(actor, clientId) && !isPlatformAdmin(actor)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }

  const groupIds = input.groupIds ?? [];
  const auth = requireAdminAuth();
  const db = requireAdminDb();
  const now = Date.now();

  const created = await auth.createUser({
    email,
    password,
    displayName: input.displayName?.trim() || undefined,
    emailVerified: false,
    disabled: false,
  });

  await setUserClaims(created.uid, {
    role,
    ...(clientId ? { clientId } : {}),
    ...(groupIds.length ? { groupIds } : {}),
  });

  const record: UserRecord = {
    uid: created.uid,
    email,
    displayName: input.displayName?.trim() || null,
    photoURL: null,
    role,
    clientId,
    groupIds,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  await db.collection(COLLECTIONS.users).doc(created.uid).set(record, { merge: true });
  return record;
}

export async function listLearningPaths(user: SessionUser): Promise<LearningPathRecord[]> {
  const db = requireAdminDb();
  if (isPlatformAdmin(user)) {
    const snap = await db.collection(COLLECTIONS.learningPaths).get();
    return snap.docs
      .map((d) => d.data() as LearningPathRecord)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }
  // Client admins see shared (null) published + their own tenant paths.
  // Filter/sort in memory to avoid composite-index bootstrapping delays.
  const snap = await db.collection(COLLECTIONS.learningPaths).get();
  const map = new Map<string, LearningPathRecord>();
  for (const d of snap.docs) {
    const path = d.data() as LearningPathRecord;
    const isSharedPublished = path.clientId == null && path.status === 'published';
    const isOwn = user.clientId != null && path.clientId === user.clientId;
    if (isSharedPublished || isOwn) map.set(d.id, path);
  }
  return [...map.values()].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}

export async function upsertLearningPath(
  user: SessionUser,
  input: Omit<LearningPathRecord, 'createdAt' | 'updatedAt' | 'createdBy'> & {
    createdBy?: string;
  },
): Promise<LearningPathRecord> {
  if (!isPlatformAdmin(user) && !(user.role === 'client_admin' && input.clientId === user.clientId)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  if (input.clientId === null && !isPlatformAdmin(user)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const now = Date.now();
  const ref = db.collection(COLLECTIONS.learningPaths).doc(input.id);
  const existing = await ref.get();
  const record: LearningPathRecord = {
    ...input,
    createdBy: existing.exists
      ? ((existing.data() as LearningPathRecord).createdBy ?? user.uid)
      : user.uid,
    createdAt: existing.exists ? ((existing.data() as LearningPathRecord).createdAt ?? now) : now,
    updatedAt: now,
  };
  await ref.set(record, { merge: true });
  return record;
}

export async function deleteLearningPath(user: SessionUser, pathId: string): Promise<void> {
  const db = requireAdminDb();
  const ref = db.collection(COLLECTIONS.learningPaths).doc(pathId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const path = snap.data() as LearningPathRecord;
  if (!canEditLearningPath(user, path.clientId ?? null)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  await ref.delete();

  // Drop assignments that pointed at the deleted path.
  const assignments = await db
    .collection(COLLECTIONS.pathAssignments)
    .where('pathId', '==', pathId)
    .get();
  if (!assignments.empty) {
    const batch = db.batch();
    for (const doc of assignments.docs) batch.delete(doc.ref);
    await batch.commit();
  }
}

export async function listAssignments(
  user: SessionUser,
  clientId: string,
): Promise<PathAssignmentRecord[]> {
  if (!canAdministerClient(user, clientId)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  const db = requireAdminDb();
  const snap = await db
    .collection(COLLECTIONS.pathAssignments)
    .where('clientId', '==', clientId)
    .get();
  return snap.docs.map((d) => d.data() as PathAssignmentRecord);
}

export async function createAssignment(
  user: SessionUser,
  input: {
    pathId: string;
    clientId: string;
    scope: 'client' | 'group' | 'user';
    groupId?: string;
    uid?: string;
    mandatory?: boolean;
  },
): Promise<PathAssignmentRecord> {
  if (!canAdministerClient(user, input.clientId)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  if (input.scope === 'group' && !input.groupId) {
    throw Object.assign(new Error('groupId required'), { name: 'ValidationError' });
  }
  if (input.scope === 'user' && !input.uid) {
    throw Object.assign(new Error('uid required'), { name: 'ValidationError' });
  }
  const db = requireAdminDb();
  const now = Date.now();
  const ref = db.collection(COLLECTIONS.pathAssignments).doc();
  const record: PathAssignmentRecord = {
    id: ref.id,
    pathId: input.pathId,
    clientId: input.clientId,
    scope: input.scope,
    mandatory: input.mandatory ?? true,
    assignedBy: user.uid,
    createdAt: now,
  };
  if (input.scope === 'group' && input.groupId) {
    record.groupId = input.groupId;
  }
  if (input.scope === 'user' && input.uid) {
    record.uid = input.uid;
  }
  await ref.set(record);
  return record;
}

export async function deleteAssignment(user: SessionUser, assignmentId: string): Promise<void> {
  const db = requireAdminDb();
  const ref = db.collection(COLLECTIONS.pathAssignments).doc(assignmentId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const data = snap.data() as PathAssignmentRecord;
  if (!canAdministerClient(user, data.clientId)) {
    const error = new Error('Forbidden');
    error.name = 'ForbiddenError';
    throw error;
  }
  await ref.delete();
}

/** Lookup by conventional path id `classroom-{id}` or scan by classroomId field. */
export async function getLearningPathByClassroomId(
  classroomId: string,
): Promise<LearningPathRecord | null> {
  const db = requireAdminDb();
  const direct = await db.collection(COLLECTIONS.learningPaths).doc(`classroom-${classroomId}`).get();
  if (direct.exists) return direct.data() as LearningPathRecord;

  const snap = await db
    .collection(COLLECTIONS.learningPaths)
    .where('classroomId', '==', classroomId)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].data() as LearningPathRecord;
}

/**
 * Whether the user may load a classroom package (JSON + media proxy).
 * Platform admins: always. Client staff: shared published or own-tenant paths.
 * Learners: only assigned published paths.
 */
export async function canAccessClassroom(
  user: SessionUser,
  classroomId: string,
): Promise<boolean> {
  if (isPlatformAdmin(user)) return true;

  const path = await getLearningPathByClassroomId(classroomId);
  if (!path) {
    // Legacy/local classroom with no learning-path record: allow staff only.
    return user.role === 'client_admin' || user.role === 'manager';
  }

  if (user.role === 'client_admin' || user.role === 'manager') {
    if (path.clientId == null) return path.status === 'published';
    return path.clientId === user.clientId;
  }

  if (path.status !== 'published') return false;
  const visible = await listVisiblePathsForUser(user);
  return visible.some((p) => p.classroomId === classroomId || p.id === path.id);
}

/**
 * Paths visible to the current learner: union of client / group / user assignments.
 * Platform admins see every published path.
 */
export async function listVisiblePathsForUser(user: SessionUser): Promise<LearningPathRecord[]> {
  const db = requireAdminDb();

  if (isPlatformAdmin(user)) {
    const snap = await db
      .collection(COLLECTIONS.learningPaths)
      .where('status', '==', 'published')
      .get();
    return snap.docs
      .map((d) => d.data() as LearningPathRecord)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }

  if (!user.clientId) return [];

  const assignmentsSnap = await db
    .collection(COLLECTIONS.pathAssignments)
    .where('clientId', '==', user.clientId)
    .get();

  const pathIds = new Set<string>();
  for (const doc of assignmentsSnap.docs) {
    const a = doc.data() as PathAssignmentRecord;
    if (a.scope === 'client') pathIds.add(a.pathId);
    else if (a.scope === 'group' && a.groupId && user.groupIds.includes(a.groupId)) {
      pathIds.add(a.pathId);
    } else if (a.scope === 'user' && a.uid === user.uid) {
      pathIds.add(a.pathId);
    }
  }

  if (pathIds.size === 0) return [];

  const paths: LearningPathRecord[] = [];
  // Firestore getAll is fine for small catalogs; batch in chunks of 30 if needed later.
  const refs = [...pathIds].map((id) => db.collection(COLLECTIONS.learningPaths).doc(id));
  const docs = await db.getAll(...refs);
  for (const doc of docs) {
    if (!doc.exists) continue;
    const path = doc.data() as LearningPathRecord;
    if (path.status === 'published') paths.push(path);
  }
  return paths.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}
