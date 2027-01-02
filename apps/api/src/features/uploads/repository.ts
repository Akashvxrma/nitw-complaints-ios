import type { D1Database } from '@cloudflare/workers-types';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { evidenceMedia, issues } from '../../shared/db/schema';

/** Which of these files belong to a report. One JSON parameter, because D1 allows 100 parameters and a page holds 1,000 keys. */
export async function findAttachedKeys(db: D1Database, keys: string[]): Promise<Set<string>> {
  const { results } = await db.prepare('SELECT storage_key AS k FROM evidence_media WHERE storage_key IN (SELECT value FROM json_each(?))').bind(JSON.stringify(keys)).all<{ k: string }>();
  return new Set(results.map((r) => r.k));
}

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
