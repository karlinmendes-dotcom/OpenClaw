/**
 * Public Firebase web config, read from `NEXT_PUBLIC_*` env vars that Next.js
 * inlines at build time. These values are not secrets — access is enforced by
 * Firestore/Storage rules and by server-side session verification.
 *
 * When `projectId` is missing the whole tenancy layer stays dormant and the app
 * keeps working in local-only mode.
 */

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

const rawConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? '',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(rawConfig.apiKey && rawConfig.projectId && rawConfig.appId);
}

export function getFirebaseWebConfig(): FirebaseWebConfig {
  if (!isFirebaseConfigured()) {
    throw new Error(
      'Firebase is not configured. Set NEXT_PUBLIC_FIREBASE_API_KEY, ' +
        'NEXT_PUBLIC_FIREBASE_PROJECT_ID and NEXT_PUBLIC_FIREBASE_APP_ID.',
    );
  }
  return {
    apiKey: rawConfig.apiKey,
    authDomain: rawConfig.authDomain || `${rawConfig.projectId}.firebaseapp.com`,
    projectId: rawConfig.projectId,
    storageBucket: rawConfig.storageBucket || `${rawConfig.projectId}.firebasestorage.app`,
    messagingSenderId: rawConfig.messagingSenderId,
    appId: rawConfig.appId,
    ...(rawConfig.measurementId ? { measurementId: rawConfig.measurementId } : {}),
  };
}

/** Name of the httpOnly cookie holding the Firebase session. */
export const SESSION_COOKIE_NAME = 'ariadna_session';

/** Session lifetime, clamped to the 14-day maximum Firebase allows. */
export function getSessionDurationMs(): number {
  const days = Number(process.env.FIREBASE_SESSION_DAYS ?? '5');
  const safeDays = Number.isFinite(days) ? Math.min(Math.max(days, 1), 14) : 5;
  return safeDays * 24 * 60 * 60 * 1000;
}
