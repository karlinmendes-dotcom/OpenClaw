/**
 * Assigns role and tenancy to a Firebase user, writing both the custom claims
 * (what Firestore rules read) and the `users` document (what the admin UI
 * lists). This is the bootstrap path for the very first platform_admin, since
 * no one can grant that role through the app yet.
 *
 * Usage:
 *   node scripts/set-user-role.mjs <email> <role> [clientId] [groupId,groupId]
 *
 * Example:
 *   node scripts/set-user-role.mjs oscar@multiversica.com platform_admin
 *   node scripts/set-user-role.mjs ana@acme.com client_admin acme
 *
 * Requires the same Admin credentials the server uses (see .env.local).
 */
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const VALID_ROLES = ['platform_admin', 'client_admin', 'manager', 'learner'];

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

async function main() {
  const [email, role, clientId, groupList] = process.argv.slice(2);

  if (!email || !role) {
    console.error('Usage: node scripts/set-user-role.mjs <email> <role> [clientId] [groupIds]');
    console.error(`Roles: ${VALID_ROLES.join(', ')}`);
    process.exit(1);
  }

  if (!VALID_ROLES.includes(role)) {
    console.error(`Unknown role "${role}". Expected one of: ${VALID_ROLES.join(', ')}`);
    process.exit(1);
  }

  if (role !== 'platform_admin' && !clientId) {
    console.error(`Role "${role}" needs a clientId.`);
    process.exit(1);
  }

  loadEnvLocal();
  const credentials = resolveCredentials();
  if (!credentials) {
    console.error(
      'No Admin credentials found. Set FIREBASE_SERVICE_ACCOUNT_JSON, or ' +
        'FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY in .env.local.',
    );
    process.exit(1);
  }

  const app = initializeApp({ credential: cert(credentials), projectId: credentials.projectId });
  const auth = getAuth(app);
  const databaseId =
    process.env.FIREBASE_FIRESTORE_DATABASE?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE?.trim() ||
    '(default)';
  const db = getFirestore(app, databaseId);

  const user = await auth.getUserByEmail(email);
  const groupIds = groupList
    ? groupList
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
    : [];

  await auth.setCustomUserClaims(user.uid, {
    role,
    ...(clientId ? { clientId } : {}),
    ...(groupIds.length ? { groupIds } : {}),
  });

  const now = Date.now();
  await db
    .collection('users')
    .doc(user.uid)
    .set(
      {
        uid: user.uid,
        email: user.email ?? null,
        displayName: user.displayName ?? null,
        photoURL: user.photoURL ?? null,
        role,
        clientId: clientId ?? null,
        groupIds,
        status: 'active',
        updatedAt: now,
        createdAt: now,
      },
      { merge: true },
    );

  // Existing sessions carry the old claims until their token refreshes.
  await auth.revokeRefreshTokens(user.uid);

  console.log(`✓ ${email} → ${role}${clientId ? ` @ ${clientId}` : ''}`);
  console.log('  The user must sign in again to pick up the new claims.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
