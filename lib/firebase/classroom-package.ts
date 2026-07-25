import 'server-only';

import { promises as fs } from 'fs';
import path from 'path';
import { getAdminDb, getAdminStorage, isAdminConfigured } from './admin';
import { COLLECTIONS, type LearningPathRecord } from './types';
import type { Scene, Stage } from '@/lib/types/stage';
import { createLogger } from '@/lib/logger';

const log = createLogger('ClassroomPackage');

export interface ClassroomPackagePayload {
  id: string;
  stage: Stage;
  scenes: Scene[];
  createdAt: string;
}

/** Storage prefix for a classroom package (no trailing slash). */
export function buildPackagePrefix(classroomId: string, clientId: string | null | undefined): string {
  if (clientId) return `clients/${clientId}/classrooms/${classroomId}`;
  return `learning-paths/shared/${classroomId}`;
}

export function classroomJsonObjectPath(packagePrefix: string): string {
  return `${packagePrefix}/classroom.json`;
}

export function classroomAssetObjectPath(packagePrefix: string, relativePath: string): string {
  return `${packagePrefix}/${relativePath.replace(/^\/+/, '')}`;
}

const MIME_BY_EXT: Record<string, string> = {
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
};

function contentTypeFor(filePath: string): string {
  return MIME_BY_EXT[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

export function isClassroomPackageStorageAvailable(): boolean {
  return isAdminConfigured() && getAdminStorage() !== null;
}

/**
 * Resolves the Storage prefix for a classroom: LearningPath.packagePath,
 * derived from the path's clientId, or the shared default.
 */
export async function resolvePackagePrefix(classroomId: string): Promise<string> {
  const db = getAdminDb();
  if (db) {
    const pathDoc = await db
      .collection(COLLECTIONS.learningPaths)
      .doc(`classroom-${classroomId}`)
      .get();
    if (pathDoc.exists) {
      const record = pathDoc.data() as LearningPathRecord;
      if (record.packagePath) return record.packagePath;
      return buildPackagePrefix(classroomId, record.clientId ?? null);
    }
  }
  return buildPackagePrefix(classroomId, null);
}

export async function uploadClassroomPackage(
  payload: ClassroomPackagePayload,
  options: { clientId?: string | null; localAssetsDir?: string } = {},
): Promise<string> {
  const storage = getAdminStorage();
  if (!storage) throw new Error('Firebase Storage Admin is not configured');

  const packagePrefix = buildPackagePrefix(payload.id, options.clientId ?? null);
  const bucket = storage.bucket();
  const jsonPath = classroomJsonObjectPath(packagePrefix);
  const body = Buffer.from(JSON.stringify(payload), 'utf8');

  try {
    await bucket.file(jsonPath).save(body, {
      contentType: 'application/json',
      resumable: false,
      metadata: {
        cacheControl: 'private, max-age=60',
        metadata: {
          classroomId: payload.id,
          kind: 'classroom-package',
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const projectId =
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      'your-project';
    throw new Error(
      `Failed to upload classroom package to Firebase Storage (${bucket.name}/${jsonPath}): ${message}. ` +
        `If Storage is not enabled, open https://console.firebase.google.com/project/${projectId}/storage and click Get Started.`,
    );
  }

  if (options.localAssetsDir) {
    await uploadLocalAssetTree(packagePrefix, options.localAssetsDir);
  }

  log.info(`Uploaded classroom package to gs://${bucket.name}/${packagePrefix}`);
  return packagePrefix;
}

async function uploadLocalAssetTree(packagePrefix: string, localRoot: string): Promise<void> {
  const storage = getAdminStorage();
  if (!storage) return;

  for (const sub of ['media', 'audio'] as const) {
    const dir = path.join(localRoot, sub);
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }

    const bucket = storage.bucket();
    for (const name of entries) {
      const filePath = path.join(dir, name);
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) continue;
      const objectPath = classroomAssetObjectPath(packagePrefix, `${sub}/${name}`);
      const buffer = await fs.readFile(filePath);
      await bucket.file(objectPath).save(buffer, {
        contentType: contentTypeFor(filePath),
        resumable: false,
        metadata: { cacheControl: 'public, max-age=86400, immutable' },
      });
    }
  }
}

/** Uploads a single media/audio buffer that was just written to disk (or in memory). */
export async function uploadClassroomAsset(
  classroomId: string,
  relativePath: string,
  buffer: Buffer,
  clientId?: string | null,
): Promise<string> {
  const storage = getAdminStorage();
  if (!storage) throw new Error('Firebase Storage Admin is not configured');

  const packagePrefix = await resolvePackagePrefixForUpload(classroomId, clientId);
  const objectPath = classroomAssetObjectPath(packagePrefix, relativePath);
  await storage.bucket().file(objectPath).save(buffer, {
    contentType: contentTypeFor(relativePath),
    resumable: false,
    metadata: { cacheControl: 'public, max-age=86400, immutable' },
  });
  return objectPath;
}

async function resolvePackagePrefixForUpload(
  classroomId: string,
  clientId?: string | null,
): Promise<string> {
  if (clientId !== undefined) return buildPackagePrefix(classroomId, clientId);
  return resolvePackagePrefix(classroomId);
}

export async function downloadClassroomPackage(
  classroomId: string,
): Promise<ClassroomPackagePayload | null> {
  const storage = getAdminStorage();
  if (!storage) return null;

  const packagePrefix = await resolvePackagePrefix(classroomId);
  const jsonPath = classroomJsonObjectPath(packagePrefix);
  const file = storage.bucket().file(jsonPath);

  try {
    const [exists] = await file.exists();
    if (!exists) {
      // Retry shared prefix if we derived a tenant path that does not exist yet.
      if (!packagePrefix.startsWith('learning-paths/shared/')) {
        const shared = buildPackagePrefix(classroomId, null);
        const sharedFile = storage.bucket().file(classroomJsonObjectPath(shared));
        const [sharedExists] = await sharedFile.exists();
        if (!sharedExists) return null;
        const [buf] = await sharedFile.download();
        return JSON.parse(buf.toString('utf8')) as ClassroomPackagePayload;
      }
      return null;
    }
    const [buf] = await file.download();
    return JSON.parse(buf.toString('utf8')) as ClassroomPackagePayload;
  } catch (error) {
    log.warn(`Failed to download classroom package ${classroomId}:`, error);
    return null;
  }
}

export async function downloadClassroomAsset(
  classroomId: string,
  relativePath: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const storage = getAdminStorage();
  if (!storage) return null;

  const packagePrefix = await resolvePackagePrefix(classroomId);
  const candidates = [packagePrefix];
  if (!packagePrefix.startsWith('learning-paths/shared/')) {
    candidates.push(buildPackagePrefix(classroomId, null));
  }

  for (const prefix of candidates) {
    const objectPath = classroomAssetObjectPath(prefix, relativePath);
    const file = storage.bucket().file(objectPath);
    try {
      const [exists] = await file.exists();
      if (!exists) continue;
      const [buffer] = await file.download();
      return { buffer, contentType: contentTypeFor(relativePath) };
    } catch (error) {
      log.debug(`Asset miss ${objectPath}:`, error);
    }
  }
  return null;
}
