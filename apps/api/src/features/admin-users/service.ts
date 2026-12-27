// ADMIN assigns roles and hostel or category scopes. The API reads them per request, so a change takes effect at once.
import { ConflictError, NotFoundError, type AdminUser, type RoleAssignment } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { emailHash } from '../../shared/escrow';
import { logger } from '../../shared/logger';
import { jsonList as list, type Viewer } from '../../shared/viewer';
import * as repo from './repository';

export const toAdminUser = (r: repo.UserRow, now = Date.now()): AdminUser => ({
  id: r.id,
  displayName: r.display_name,
  emailDomain: r.email_domain,
  role: r.role,
  assignedHostels: list(r.assigned_hostels),
  assignedCategories: list(r.assigned_categories),
  suspended: (r.is_suspended_until ?? 0) > now,
});

/** Addresses are never stored, so a full address is looked up by its keyed hash and never echoed back. */
export async function searchUsers(config: Config, q: string) {
  const query = q.includes('@') ? { emailHash: await emailHash(q, config.ESCROW_ENCRYPTION_KEY) } : { name: q };
  return { users: (await repo.searchUsers(config.DB, query)).map((r) => toAdminUser(r)) };
}

export async function assignRole(config: Config, actor: Viewer, userId: string, input: RoleAssignment) {
  if (userId === actor.id) throw new ConflictError('You cannot change your own role. Ask another admin.');
  if (!(await repo.findUser(config.DB, userId))) throw new NotFoundError('User not found');
  await config.DB.batch(repo.grantStatements(config.DB, { id: userId }, { ...input, id: crypto.randomUUID(), actorUserId: actor.id, now: Date.now() }));
  const updated = await repo.findUser(config.DB, userId);
  if (!updated) throw new NotFoundError('User not found');
  logger.info('role assigned', { role: input.role, hostels: input.assignedHostels.length, categories: input.assignedCategories.length });
  return { user: toAdminUser(updated) };
}
