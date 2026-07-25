import type { SessionUser, UserRole } from './types';

/** Higher wins. Used for "at least this role" checks. */
const ROLE_RANK: Record<UserRole, number> = {
  learner: 0,
  manager: 1,
  client_admin: 2,
  platform_admin: 3,
};

export function hasAtLeastRole(user: SessionUser | null, minimum: UserRole): boolean {
  if (!user) return false;
  return ROLE_RANK[user.role] >= ROLE_RANK[minimum];
}

export function isPlatformAdmin(user: SessionUser | null): boolean {
  return user?.role === 'platform_admin';
}

/** Any role that can administer a tenant's groups, users and assignments. */
export function canAdministerClient(user: SessionUser | null, clientId: string): boolean {
  if (!user) return false;
  if (user.role === 'platform_admin') return true;
  return user.role === 'client_admin' && user.clientId === clientId;
}

/** Managers and admins can read aggregated dashboards for their tenant. */
export function canReadClientDashboards(user: SessionUser | null, clientId: string): boolean {
  if (!user) return false;
  if (user.role === 'platform_admin') return true;
  return hasAtLeastRole(user, 'manager') && user.clientId === clientId;
}

/** Roles allowed to configure providers / open the AI settings dialog. */
export function canConfigureAi(user: SessionUser | null): boolean {
  return hasAtLeastRole(user, 'client_admin');
}

/** Roles allowed into the /admin console. */
export function canAccessAdmin(user: SessionUser | null): boolean {
  return hasAtLeastRole(user, 'client_admin');
}

/** Only the master tenant mutates the shared learning-path library. */
export function canEditLearningPath(
  user: SessionUser | null,
  pathClientId: string | null,
): boolean {
  if (!user) return false;
  if (user.role === 'platform_admin') return true;
  if (pathClientId === null) return false;
  return user.role === 'client_admin' && user.clientId === pathClientId;
}
