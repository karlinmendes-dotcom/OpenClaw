/**
 * Whether sign-in is actually enforceable. Edge-safe: no Node APIs, no
 * `server-only`, so `middleware.ts` can import it.
 *
 * Enforcement requires BOTH halves of the setup — the public web config (so a
 * user can sign in) and Admin credentials (so the server can verify the
 * resulting session). With only one half present the app stays in local-only
 * mode instead of locking everyone out.
 *
 * Do not import this from client components: the `FIREBASE_*` vars it reads are
 * server-side and would always evaluate to `undefined` in the browser bundle.
 */
export function isAuthEnforced(): boolean {
  const hasWebConfig = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  );

  const hasAdminCredentials = Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
  );

  return hasWebConfig && hasAdminCredentials;
}

/** Routes reachable without a session, so users can actually sign in. */
export const PUBLIC_PATH_PREFIXES = [
  '/login',
  '/marketing',
  '/api/auth/',
  '/api/health',
  '/api/access-code/',
] as const;

/**
 * Assets served straight out of `public/` — logos, fonts, manifests. Without
 * this the login page would redirect its own images back to itself.
 */
const STATIC_ASSET_PATTERN =
  /\.(png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|otf|css|js|map|json|txt|xml|mp3|wav|webmanifest)$/i;

export function isPublicPath(pathname: string): boolean {
  if (pathname === '/') return true;
  if (STATIC_ASSET_PATTERN.test(pathname)) return true;
  return PUBLIC_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}
