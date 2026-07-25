/**
 * Read-only health check for the Firebase setup. Verifies that the Admin
 * credentials in .env.local actually work against the live project, so
 * onboarding problems surface here instead of at first login.
 *
 * Usage: node scripts/firebase-doctor.mjs
 */
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function loadEnvLocal() {
  try {
    const contents = readFileSync(new URL('../.env.local', import.meta.url), 'utf8');
    // Split on CRLF as well: a trailing \r is a line terminator, which `.` in
    // the value pattern below refuses to match.
    for (const line of contents.split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key]) continue;
      process.env[key] = rawValue.trim().replace(/^["']|["']$/g, '');
    }
  } catch {
    // No .env.local — rely on the ambient environment.
  }
}

function resolveCredentials() {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (json) {
    const decoded = json.startsWith('{') ? json : Buffer.from(json, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded);
    return {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key.replace(/\\n/g, '\n'),
    };
  }

  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey };
}

const checks = [];
function record(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  loadEnvLocal();

  const webConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  );
  record(
    'Web config (NEXT_PUBLIC_FIREBASE_*)',
    webConfigured,
    webConfigured ? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID : 'missing',
  );

  const credentials = resolveCredentials();
  record(
    'Admin credentials',
    Boolean(credentials),
    credentials ? credentials.clientEmail : 'missing — sign-in cannot be verified server-side',
  );
  if (!credentials) process.exit(1);

  const app = initializeApp({ credential: cert(credentials), projectId: credentials.projectId });

  try {
    const result = await getAuth(app).listUsers(1);
    record('Firebase Auth reachable', true, `${result.users.length} user(s) sampled`);
  } catch (error) {
    record('Firebase Auth reachable', false, error.message);
  }

  try {
    const databaseId =
      process.env.FIREBASE_FIRESTORE_DATABASE?.trim() ||
      process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE?.trim() ||
      '(default)';
    const collections = await getFirestore(app, databaseId).listCollections();
    const names = collections.map((c) => c.id);
    record(
      'Firestore reachable',
      true,
      `db=${databaseId}; ${names.length ? `collections: ${names.join(', ')}` : 'database is empty'}`,
    );
  } catch (error) {
    record('Firestore reachable', false, error.message);
  }

  const failed = checks.filter((c) => !c.ok);
  if (failed.length) {
    console.log(`\n${failed.length} check(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll checks passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
