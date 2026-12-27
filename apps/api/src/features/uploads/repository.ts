import type { D1Database } from '@cloudflare/workers-types';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { evidenceMedia, issues } from '../../shared/db/schema';

/** The complaint this file is attached to: its hostel decides who may see it. Undefined while it is only a draft upload. */
export async function findOwnerIssue(db: D1Database, storageKey: string) {
  const rows = await drizzle(db)
    .select({ hostelCode: issues.hostelCode, moderationState: issues.moderationState })
    .from(evidenceMedia)
    .innerJoin(issues, eq(evidenceMedia.issueId, issues.id))
    .where(eq(evidenceMedia.storageKey, storageKey))
    .limit(1);
  return rows[0];
}
