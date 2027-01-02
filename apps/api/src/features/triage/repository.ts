import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { Category, HostelCode, TriageQuery } from '@complaints/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { complaintPlace, stillOpen, visible } from '../../shared/db/issue-rows';
import { issues, placeOverrides, places } from '../../shared/db/schema';
import { insertWhere, rowExists, type Condition, type HistoryRow } from '../../shared/db/guarded';
import { notifyStatement } from '../../shared/db/notify';

/** `categories: null` is every category (wardens and admins); a resolver always carries a list. */
export type Scope = { hostels: HostelCode[]; categories: string[] | null };

export function findQueue(db: D1Database, scope: Scope, filter: TriageQuery) {
  return drizzle(db)
    // Only what the queue shows: every open complaint in scope is read, and long descriptions would cost CPU for nothing.
    .select({
      issue: {
        publicId: issues.publicId, title: issues.title, category: issues.category, severity: issues.severity, status: issues.status,
        spotNote: issues.spotNote, upvoteCount: issues.upvoteCount, createdAt: issues.createdAt, updatedAt: issues.updatedAt,
        resolvedAt: issues.resolvedAt, externalTicketRef: issues.externalTicketRef, waitingPartsEta: issues.waitingPartsEta,
        chronicReopen: issues.chronicReopen, escalationTier: issues.escalationTier, slaStartedAt: issues.slaStartedAt,
        slaDueAt: issues.slaDueAt, slaPausedUntil: issues.slaPausedUntil,
      },
      place: complaintPlace,
    })
    .from(issues)
    .innerJoin(places, eq(issues.placeId, places.id))
    .leftJoin(placeOverrides, eq(placeOverrides.placeId, places.id))
    .where(
      and(
        visible,
        inArray(issues.hostelCode, scope.hostels),
        scope.categories ? inArray(issues.category, scope.categories as Category[]) : undefined,
        filter.status ? eq(issues.status, filter.status) : stillOpen,
        filter.category ? eq(issues.category, filter.category) : undefined,
        filter.hostel ? eq(issues.hostelCode, filter.hostel) : undefined,
        filter.block ? eq(issues.block, filter.block) : undefined,
      ),
    );
}

export function findByPublicIds(db: D1Database, publicIds: string[]) {
  return drizzle(db).select().from(issues).where(inArray(issues.publicId, publicIds));
}

/** All in one batch; each issue has its own guard, so one that moved meanwhile is skipped, not half-written. */
export async function acknowledgeAll(db: D1Database, histories: HistoryRow[]): Promise<boolean[]> {
  const perIssue = histories.map((history): D1PreparedStatement[] => {
    const guard = rowExists('status_history', history.id);
    const now = history.created_at;
    return [
      insertWhere(db, 'status_history', history, { sql: "EXISTS (SELECT 1 FROM issues WHERE id = ? AND status = 'Open' AND merged_into_issue_id IS NULL)", params: [history.issue_id] }),
      db.prepare(`UPDATE issues SET status = 'Acknowledged', acknowledged_at = COALESCE(acknowledged_at, ?), updated_at = ? WHERE id = ? AND ${guard.sql}`).bind(now, now, history.issue_id, ...guard.params),
      notifyStatement(db, ['WATCHERS'], { issueId: history.issue_id, type: 'STATUS_CHANGE', title: 'Your complaint was acknowledged', body: 'Hostel staff have picked it up.', now }, guard),
    ];
  });
  const results = await db.batch(perIssue.flat());
  return histories.map((_, i) => results[i * 3]?.meta.changes === 1);
}

/** The history row is the guard: it lands only while `condition` still holds, and the rest follows it. */
export async function guardedChange(
  db: D1Database,
  history: HistoryRow,
  condition: Condition,
  update: { sql: string; params: unknown[] },
  extra: (guard: Condition) => D1PreparedStatement[] = () => [],
): Promise<boolean> {
  const guard = rowExists('status_history', history.id);
  const [first] = await db.batch([
    insertWhere(db, 'status_history', history, condition),
    db.prepare(`UPDATE issues SET ${update.sql} WHERE id = ? AND ${guard.sql}`).bind(...update.params, history.issue_id, ...guard.params),
    ...extra(guard),
  ]);
  return first?.meta.changes === 1;
}
