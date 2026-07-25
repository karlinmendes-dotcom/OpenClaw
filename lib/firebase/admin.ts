import 'server-only';

import {
  cert,
  getApps,
  initializeApp,
  applicationDefault,
  type App,
  type AppOptions,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';
import { createLogger } from '@/lib/logger';

const log = createLogger('FirebaseAdmin');

const ADMIN_APP_NAME = 'ariadna-admin';
let firestoreSettingsApplied = false;

interface ServiceAccountFields {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

/**
 * Accepts the service-account JSON either raw or base64-encoded, so it can be
 * pasted into a single-line env var on any host.
 */
function parseServiceAccountJson(value: string): ServiceAccountFields | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const candidate = trimmed.startsWith('{')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');

  try {
    const parsed = JSON.parse(candidate) as Record<string, string>;
    const projectId = parsed.project_id ?? parsed.projectId;
    const clientEmail = parsed.client_email ?? parsed.clientEmail;
    const privateKey = parsed.private_key ?? parsed.privateKey;
    if (!projectId || !clientEmail || !privateKey) return null;
    return { projectId, clientEmail, privateKey: normalizePrivateKey(privateKey) };
  } catch (error) {
    log.error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON:', error);
    return null;
  }
}

/** Env vars store the PEM with literal `\n` sequences; restore real newlines. */
function normalizePrivateKey(key: string): string {
  return key.includes('\\n') ? key.replace(/\\n/g, '\n') : key;
}

function resolveCredentials(): ServiceAccountFields | null {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (json) {
    const parsed = parseServiceAccountJson(json);
    if (parsed) return parsed;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey: normalizePrivateKey(privateKey) };
  }

  return null;
}

function resolveStorageBucket(projectId?: string): string | undefined {
  return (
    process.env.FIREBASE_STORAGE_BUCKET ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    (projectId ? `${projectId}.firebasestorage.app` : undefined)
  );
}

let cachedApp: App | null = null;
let initFailed = false;

/**
 * Returns the Admin app, or `null` when no credentials are available. Callers
 * must handle `null` so the app still runs in local-only mode without Firebase.
 */
export function getAdminApp(): App | null {
  if (cachedApp) return cachedApp;
  if (initFailed) return null;

  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
  if (existing) {
    cachedApp = existing;
    return cachedApp;
  }

  const credentials = resolveCredentials();
  const hasAdc = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GCLOUD_PROJECT);

  if (!credentials && !hasAdc) {
    initFailed = true;
    log.warn(
      'No Admin SDK credentials found — tenancy features are disabled. ' +
        'Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY.',
    );
    return null;
  }

  try {
    const options: AppOptions = credentials
      ? {
          credential: cert({
            projectId: credentials.projectId,
            clientEmail: credentials.clientEmail,
            privateKey: credentials.privateKey,
          }),
          projectId: credentials.projectId,
          storageBucket: resolveStorageBucket(credentials.projectId),
        }
      : {
          credential: applicationDefault(),
          storageBucket: resolveStorageBucket(process.env.GCLOUD_PROJECT),
        };

    cachedApp = initializeApp(options, ADMIN_APP_NAME);
    return cachedApp;
  } catch (error) {
    initFailed = true;
    log.error('Failed to initialize Firebase Admin:', error);
    return null;
  }
}

export function isAdminConfigured(): boolean {
  return getAdminApp() !== null;
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

/**
 * Named Firestore database id. Projects that skip the automatic `(default)`
 * instance (common when creating the first DB from the console with a custom
 * name) must point here explicitly — otherwise every call returns NOT_FOUND.
 */
export function getFirestoreDatabaseId(): string {
  return (
    process.env.FIREBASE_FIRESTORE_DATABASE?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE?.trim() ||
    '(default)'
  );
}

export function getAdminDb(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  const db = getFirestore(app, getFirestoreDatabaseId());
  if (!firestoreSettingsApplied) {
    // Optional fields often land as `undefined` in TS objects; Firestore rejects
    // them unless we strip them. Apply once per process.
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // settings() throws if called twice on the same instance — fine.
    }
    firestoreSettingsApplied = true;
  }
  return db;
}

export function getAdminStorage(): Storage | null {
  const app = getAdminApp();
  return app ? getStorage(app) : null;
}

/**
 * Same as `getAdminDb` but throws, for routes that are meaningless without
 * Firestore and should surface a clear 503 instead of silently no-op'ing.
 */
export function requireAdminDb(): Firestore {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is not configured');
  return db;
}

export function requireAdminAuth(): Auth {
  const auth = getAdminAuth();
  if (!auth) throw new Error('Firebase Auth Admin is not configured');
  return auth;
}
