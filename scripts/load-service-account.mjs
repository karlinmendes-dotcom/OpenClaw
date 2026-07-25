/**
 * Loads a Firebase service-account JSON file into .env.local as a single-line
 * FIREBASE_SERVICE_ACCOUNT_JSON value, without ever printing the private key.
 *
 * Usage: node scripts/load-service-account.mjs <path-to-service-account.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) {
  console.error('Usage: node scripts/load-service-account.mjs <path-to-service-account.json>');
  process.exit(1);
}

const account = JSON.parse(readFileSync(source, 'utf8'));
for (const field of ['project_id', 'client_email', 'private_key']) {
  if (!account[field]) {
    console.error(`Service account is missing "${field}".`);
    process.exit(1);
  }
}

const envPath = fileURLToPath(new URL('../.env.local', import.meta.url));
const original = readFileSync(envPath, 'utf8');
const eol = original.includes('\r\n') ? '\r\n' : '\n';

// Base64 keeps the value on a single line and sidesteps dotenv quoting rules,
// which would otherwise leave the JSON's escaped quotes intact.
const serialized = Buffer.from(JSON.stringify(account), 'utf8').toString('base64');

const replacements = {
  FIREBASE_SERVICE_ACCOUNT_JSON: serialized,
  FIREBASE_PROJECT_ID: account.project_id,
  FIREBASE_CLIENT_EMAIL: account.client_email,
};

let updated = original;
for (const [key, value] of Object.entries(replacements)) {
  // `[^\r\n]*` rather than `.*`: on a CRLF file `.` cannot consume the trailing
  // \r, which would silently append a duplicate key instead of replacing.
  const pattern = new RegExp(`^${key}=[^\\r\\n]*$`, 'm');
  const line = `${key}=${value}`;
  updated = pattern.test(updated) ? updated.replace(pattern, line) : `${updated}${eol}${line}`;
}

writeFileSync(envPath, updated, 'utf8');

console.log('✓ .env.local updated');
console.log(`  project_id:   ${account.project_id}`);
console.log(`  client_email: ${account.client_email}`);
console.log(`  private_key:  loaded (${account.private_key.length} chars, not shown)`);
