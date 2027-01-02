import type { D1Database } from '@cloudflare/workers-types';
import type { UserRole } from '@complaints/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { authSessions, users } from '../../shared/db/schema';

export type NewUser = typeof users.$inferInsert & { role: UserRole };
type UserRow = typeof users.$inferSelect;

/** Insert on first sign-in. Existing users keep their admin-assigned role and scope; a closed account opens again. */
export async function upsertUser(db: D1Database, user: NewUser, overwriteRole = false): Promise<UserRow> {
  const set = overwriteRole
    ? { displayName: user.displayName, role: user.role, assignedHostels: user.assignedHostels, assignedCategories: user.assignedCategories, closedAt: null }
    : { displayName: user.displayName, closedAt: null };
  const [row] = await drizzle(db).insert(users).values(user).onConflictDoUpdate({ target: users.emailHash, set }).returning();
  if (!row) throw new Error('User upsert returned no row');
  return row;
}

/**
 * One-time move from the old unkeyed SHA-256 email hash to the keyed HMAC, on the user's next sign-in,
 * so existing accounts keep their id, role and scope. Skipped if a keyed row already exists.
 */
export async function upgradeEmailHash(db: D1Database, legacy: string, keyed: string): Promise<void> {
  await db
    .prepare('UPDATE users SET email_hash = ?2 WHERE email_hash = ?1 AND NOT EXISTS (SELECT 1 FROM users WHERE email_hash = ?2)')
    .bind(legacy, keyed)
    .run();
}

export async function findUser(db: D1Database, id: string): Promise<UserRow | undefined> {
  return drizzle(db).select().from(users).where(eq(users.id, id)).get();
}

export async function createSession(db: D1Database, session: typeof authSessions.$inferInsert) {
  await drizzle(db).insert(authSessions).values(session);
}

export async function findSession(db: D1Database, id: string) {
  return drizzle(db).select().from(authSessions).where(eq(authSessions.id, id)).get();
}

/** Compare-and-swap: only the current, live hash can be rotated, so two racing refreshes cannot both win. */
export async function rotateSession(db: D1Database, id: string, oldHash: string, newHash: string): Promise<boolean> {
  const rows = await drizzle(db)
    .update(authSessions)
    .set({ refreshTokenHash: newHash, rotatedAt: new Date() })
    .where(
      and(
        eq(authSessions.id, id),
        eq(authSessions.refreshTokenHash, oldHash),
        isNull(authSessions.revokedAt),
        gt(authSessions.expiresAt, new Date()),
      ),
    )
    .returning({ id: authSessions.id });
  return rows.length === 1;
}

export async function revokeSession(db: D1Database, id: string) {
  await drizzle(db)
    .update(authSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(authSessions.id, id), isNull(authSessions.revokedAt)));
}

/**
 * Past its expiry a session is refused whatever its state, so reuse detection no longer needs it. Revoked ones stay until
 * then. One bounded statement a day: a backlog goes over the following days.
 */
export async function purgeExpiredSessions(db: D1Database, now = Date.now(), limit = 5000): Promise<number> {
  const { meta } = await db
    .prepare('DELETE FROM auth_sessions WHERE id IN (SELECT id FROM auth_sessions WHERE expires_at <= ? LIMIT ?)')
    .bind(now, limit)
    .run();
  return meta.changes;
}
