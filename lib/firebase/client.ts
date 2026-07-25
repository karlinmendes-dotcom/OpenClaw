'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getFirebaseWebConfig, isFirebaseConfigured } from './config';
import { createLogger } from '@/lib/logger';

const log = createLogger('Firebase');

/**
 * Lazy singletons. Next.js re-executes modules across HMR boundaries, so we
 * reuse an already-initialized app instead of calling `initializeApp` twice.
 */
export function getFirebaseApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(getFirebaseWebConfig());
}

export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseApp());
}

export function getFirebaseDb(): Firestore {
  const databaseId =
    process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE?.trim() || '(default)';
  return getFirestore(getFirebaseApp(), databaseId);
}

export function getFirebaseStorage(): FirebaseStorage {
  return getStorage(getFirebaseApp());
}

/**
 * Analytics is optional and browser-only: it needs a measurementId, a window,
 * and a environment that supports cookies/indexedDB. Failures are non-fatal.
 */
export async function initFirebaseAnalytics(): Promise<void> {
  if (typeof window === 'undefined' || !isFirebaseConfigured()) return;
  if (!process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID) return;

  try {
    const { getAnalytics, isSupported } = await import('firebase/analytics');
    if (await isSupported()) getAnalytics(getFirebaseApp());
  } catch (error) {
    log.debug('Analytics unavailable:', error);
  }
}

export { isFirebaseConfigured };
