// FR-13: one guarded D1 batch moves B into A. All of it lands, or none of it.
import type { D1Database } from '@cloudflare/workers-types';
import { insertWhere, type Condition, type HistoryRow } from '../../shared/db/guarded';
import { notifyStatement } from '../../shared/db/notify';
import { releasePause } from '../../shared/db/sla-sql';
import type { ActionRow } from '../moderation/repository';
import { recountUpvotes } from '../upvotes/repository';

export type Merge = {
  sourceId: string;
  targetId: string;
  /** On the source; it is the batch's guard. */
  sourceHistory: HistoryRow;
  targetHistory: HistoryRow;
  action: ActionRow;
  /** The source's upvotes, re-keyed for the target. `count` is how many the source had when they were read. */
  votes: { count: number; voterHmacs: string[] };
  notice: { title: string; body: string };
};

export async function applyMerge(db: D1Database, { sourceId, targetId, sourceHistory, targetHistory, action, notice, votes }: Merge): Promise<boolean> {
  const now = sourceHistory.created_at;
  const guard: Condition = { sql: 'EXISTS (SELECT 1 FROM status_history WHERE id = ?)', params: [sourceHistory.id] };
  const where = (sql: string, ...params: unknown[]) => db.prepare(`${sql} AND ${guard.sql}`).bind(...params, ...guard.params);
  const release = releasePause(now);
  const [first] = await db.batch([
    // Neither side may already be merged, so a chain can never close into a loop (A -> B -> A).
    insertWhere(db, 'status_history', sourceHistory, {
      sql: `EXISTS (SELECT 1 FROM issues WHERE id = ? AND status = ? AND merged_into_issue_id IS NULL AND moderation_state = 'published')
        AND EXISTS (SELECT 1 FROM issues WHERE id = ? AND status <> 'Archived' AND merged_into_issue_id IS NULL AND moderation_state <> 'rejected')
        AND (SELECT count(*) FROM issue_upvotes WHERE issue_id = ?) = ?`,
      params: [sourceId, sourceHistory.from_status, targetId, sourceId, votes.count],
    }),
    insertWhere(db, 'status_history', targetHistory, guard),
    // Before the reports move, while "watchers of B" still means B's people.
    notifyStatement(db, ['WATCHERS'], { issueId: sourceId, type: 'STATUS_CHANGE', ...notice, now }, guard),
    where(`UPDATE issues SET status = 'Archived', archive_reason = 'DUPLICATE', merged_into_issue_id = ?, updated_at = ?, ${release.sql} WHERE id = ?`, targetId, now, ...release.params, sourceId),
    // Issues merged into B earlier now point straight at A.
    where('UPDATE issues SET merged_into_issue_id = ? WHERE merged_into_issue_id = ?', targetId, sourceId),
    where('UPDATE issue_reports SET issue_id = ? WHERE issue_id = ?', targetId, sourceId),
    where('UPDATE evidence_media SET issue_id = ? WHERE issue_id = ?', targetId, sourceId),
    where('UPDATE issue_flags SET reviewed_at = ? WHERE issue_id = ? AND reviewed_at IS NULL', now, sourceId),
    // Someone who upvoted both has one hash on the target, so they are counted once.
    db
      .prepare(`INSERT INTO issue_upvotes (issue_id, voter_hmac, created_at) SELECT ?, value, ? FROM json_each(?) WHERE ${guard.sql} ON CONFLICT DO NOTHING`)
      .bind(targetId, now, JSON.stringify(votes.voterHmacs), ...guard.params),
    recountUpvotes(db, targetId),
    // The source's first report is a detail on the target now.
    where(
      `UPDATE issues SET updated_at = ?,
        detail_count = (SELECT count(*) FROM issue_reports r WHERE r.issue_id = issues.id AND r.kind IN ('initial_report', 'observation')) - 1,
        primary_image_key = COALESCE(primary_image_key, (SELECT s.primary_image_key FROM issues s WHERE s.id = ?))
       WHERE id = ?`,
      now, sourceId, targetId,
    ),
    insertWhere(db, 'moderation_actions', action, guard),
  ]);
  return first?.meta.changes === 1;
}

/**
 * Everyone who ever had a room in this hostel: only they can have voted there. The likeliest come first (the named reporter
 * and observers of this complaint, then those living there now), so the search, and its CPU time, usually ends early.
 */
export async function findPossibleVoters(db: D1Database, hostelCode: string, issueId: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT a.user_id AS id, MAX(r.user_id IS NOT NULL) AS here,
         a.user_id IN (SELECT creator_user_id FROM issues WHERE id = ?2 AND creator_user_id IS NOT NULL
           UNION SELECT author_user_id FROM issue_reports WHERE issue_id = ?2 AND author_user_id IS NOT NULL) AS named
       FROM room_assignments a JOIN places p ON p.id = a.to_place_id AND p.hostel_code = ?1
       LEFT JOIN residences r ON r.user_id = a.user_id GROUP BY a.user_id ORDER BY named DESC, here DESC`,
    )
    .bind(hostelCode, issueId)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

export async function findVoterHmacs(db: D1Database, issueId: string): Promise<string[]> {
  const { results } = await db.prepare('SELECT voter_hmac AS v FROM issue_upvotes WHERE issue_id = ?').bind(issueId).all<{ v: string }>();
  return results.map((r) => r.v);
}
