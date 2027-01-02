// Closing an account: what names the person goes, what the hostel's record needs stays without the name.
import type { D1Database } from '@cloudflare/workers-types';
import { FORMER_RESIDENT } from '@complaints/shared';

/** After this long the address hash goes too, and nothing leads back to the person. */
export const CLOSED_HASH_DAYS = 365;

export async function closeAccount(db: D1Database, userId: string, now: number): Promise<void> {
  await db.batch([
    // The one change the history table allows (migration 0005). Before the reports, whose old label finds the rows.
    db
      .prepare(
        `UPDATE status_history SET actor_label = ?1 WHERE event_type IN ('CREATED', 'OBSERVED') AND EXISTS
           (SELECT 1 FROM issue_reports r WHERE r.author_user_id = ?2 AND r.issue_id = status_history.issue_id AND r.author_label = status_history.actor_label)`,
      )
      .bind(FORMER_RESIDENT, userId),
    db.prepare('UPDATE issue_reports SET author_label = ? WHERE author_user_id = ?').bind(FORMER_RESIDENT, userId),
    db.prepare('DELETE FROM notifications WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').bind(userId),
    db.prepare('UPDATE users SET display_name = ?, closed_at = ? WHERE id = ?').bind(FORMER_RESIDENT, now, userId),
  ]);
}

/** A suspension outlives the year, so closing the account is no way around it. */
export async function forgetClosedAccounts(db: D1Database, now = Date.now()): Promise<number> {
  const { meta } = await db
    .prepare(
      `UPDATE users SET email_hash = 'closed:' || id
       WHERE closed_at < ?1 AND email_hash NOT LIKE 'closed:%' AND COALESCE(is_suspended_until, 0) <= ?2`,
    )
    .bind(now - CLOSED_HASH_DAYS * 86_400_000, now)
    .run();
  return meta.changes;
}
