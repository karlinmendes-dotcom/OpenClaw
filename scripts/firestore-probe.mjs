/**
 * Lists Firestore databases and probes connectivity.
 * Usage: node scripts/firestore-probe.mjs
 */
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

function loadEnvLocal() {
  const contents = readFileSync(new URL('../.env.local', import.meta.url), 'utf8');
  for (const line of contents.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key]) continue;
    process.env[key] = rawValue.trim().replace(/^["']|["']$/g, '');
  }
}

loadEnvLocal();
const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
const parsed = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
const app = initializeApp({
  credential: cert({
    projectId: parsed.project_id,
    clientEmail: parsed.client_email,
    privateKey: parsed.private_key.replace(/\\n/g, '\n'),
  }),
  projectId: parsed.project_id,
});

const candidates = ['(default)', process.env.FIREBASE_FIRESTORE_DATABASE, 'ariadna'].filter(
  Boolean,
);

for (const id of candidates) {
  try {
    const db = getFirestore(app, id);
    const cols = await db.listCollections();
    console.log(`✓ database ${JSON.stringify(id)} — collections: ${cols.map((c) => c.id).join(', ') || '(empty)'}`);
  } catch (error) {
    console.log(`✗ database ${JSON.stringify(id)} — ${error.code ?? ''} ${error.message}`);
  }
}

try {
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${parsed.project_id}/databases`,
    {
      headers: {
        Authorization: `Bearer ${await app.options.credential.getAccessToken().then((t) => t.access_token)}`,
      },
    },
  );
  const body = await res.json();
  if (!res.ok) {
    console.log('\nList databases API error:', res.status, JSON.stringify(body).slice(0, 300));
  } else {
    const dbs = body.databases ?? [];
    console.log(`\nDatabases in project (${dbs.length}):`);
    for (const db of dbs) {
      console.log(
        `  - ${db.name?.split('/').pop()} | type=${db.type} | location=${db.locationId} | edition=${db.edition ?? 'n/a'}`,
      );
    }
  }
} catch (error) {
  console.log('\nCould not list databases via REST:', error.message);
}
