// Votes and their count move together: every write recounts the rows in the same batch, so the two never drift.
import type { D1Database } from '@cloudflare/workers-types';

export const recountUpvotes = (db: D1Database, issueId: string) =>
  db.prepare('UPDATE issues SET upvote_count = (SELECT count(*) FROM issue_upvotes WHERE issue_id = ?1) WHERE id = ?1').bind(issueId);

/** Only while the complaint is still open: it may have been resolved, merged or rejected since it was read. */
const STILL_OPEN = "SELECT 1 FROM issues WHERE id = ?1 AND status NOT IN ('Resolved', 'Archived') AND merged_into_issue_id IS NULL AND moderation_state <> 'rejected'";

/** Returns the count after the write and whether the complaint still took it. */
export async function setVote(db: D1Database, issueId: string, voterHmac: string, on: boolean, now = Date.now()) {
  const write = on
    ? db
        .prepare(`INSERT INTO issue_upvotes (issue_id, voter_hmac, created_at) SELECT ?1, ?2, ?3 WHERE EXISTS (${STILL_OPEN}) ON CONFLICT DO NOTHING`)
        .bind(issueId, voterHmac, now)
    : db.prepare(`DELETE FROM issue_upvotes WHERE issue_id = ?1 AND voter_hmac = ?2 AND EXISTS (${STILL_OPEN})`).bind(issueId, voterHmac);
  const [, , after] = await db.batch<{ upvotes: number; mine: number }>([
    write,
    recountUpvotes(db, issueId),
    db
      .prepare('SELECT upvote_count AS upvotes, EXISTS (SELECT 1 FROM issue_upvotes WHERE issue_id = ?1 AND voter_hmac = ?2) AS mine FROM issues WHERE id = ?1')
      .bind(issueId, voterHmac),
  ]);
  const row = after!.results[0]!;
  return { upvotes: row.upvotes, hasUpvoted: row.mine === 1 };
}

/** Which of these (complaint, my hash there) pairs exist. */
export async function findVotes(db: D1Database, pairs: { issueId: string; voterHmac: string }[]): Promise<Set<string>> {
  if (!pairs.length) return new Set();
  const { results } = await db
    .prepare(
      `SELECT v.issue_id AS id FROM json_each(?) j JOIN issue_upvotes v
       ON v.issue_id = json_extract(j.value, '$.issueId') AND v.voter_hmac = json_extract(j.value, '$.voterHmac')`,
    )
    .bind(JSON.stringify(pairs))
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}
