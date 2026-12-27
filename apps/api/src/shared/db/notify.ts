// Statement builders for notifications and escalation logs, usable inside guarded D1 batches.
// Privacy: recipients come only from named columns (issues.creator_user_id, non-pseudonymous
// observations, staff scopes). A pseudonymous reporter is never looked up, and never excluded either:
// leaving one of them out of a broadcast would identify them. Titles and notes were masked when stored, so no room number is here.
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { NotificationType } from '@complaints/shared';
import { insertWhere, type Condition } from './guarded';

/** WATCHERS: the reporter and people who added a detail, while they live there. RESOLVERS: given the hostel and category. WARDENS: given the hostel. */
export type Audience = 'WATCHERS' | 'RESOLVERS' | 'WARDENS';

const AUDIENCE_SQL: Record<Audience, string> = {
  WATCHERS: `SELECT w.id FROM (
      SELECT creator_user_id AS id FROM issues WHERE (id = ?1 OR merged_into_issue_id = ?1) AND creator_user_id IS NOT NULL
      UNION SELECT author_user_id FROM issue_reports WHERE issue_id = ?1 AND kind = 'observation' AND is_pseudonymous = 0 AND author_user_id IS NOT NULL
    ) w JOIN residences h ON h.user_id = w.id JOIN places p ON p.id = h.place_id JOIN issues i ON i.id = ?1 AND i.hostel_code = p.hostel_code`,
  RESOLVERS: `SELECT r.id FROM users r JOIN issues i ON i.id = ?1 WHERE r.role = 'RESOLVER'
    AND EXISTS (SELECT 1 FROM json_each(r.assigned_hostels) WHERE value = i.hostel_code)
    AND EXISTS (SELECT 1 FROM json_each(r.assigned_categories) WHERE value = i.category)`,
  WARDENS: `SELECT r.id FROM users r JOIN issues i ON i.id = ?1 WHERE r.role = 'WARDEN'
    AND EXISTS (SELECT 1 FROM json_each(r.assigned_hostels) WHERE value = i.hostel_code)`,
};

export type Notice = { issueId: string; type: NotificationType; title: string; body: string; now: number };

const ALWAYS: Condition = { sql: '1 = 1', params: [] };

/** One INSERT ... SELECT however many recipients there are; a user in two audiences gets one row. */
export function notifyStatement(db: D1Database, audiences: Audience[], notice: Notice, guard: Condition = ALWAYS): D1PreparedStatement {
  const recipients = audiences.map((a) => AUDIENCE_SQL[a]).join(' UNION ');
  // Numbered parameters: ?1 is the issue id (used by the audience subqueries), the guard's follow in order.
  let next = 6;
  const guardSql = guard.sql.replace(/\?/g, () => `?${next++}`);
  return db
    .prepare(
      `INSERT INTO notifications (id, user_id, issue_id, type, title, body, created_at, dispatched_at)
       SELECT lower(hex(randomblob(16))), u.id, ?1, ?2, ?3, ?4, ?5, CASE WHEN u.notification_frequency = 'IN_APP_ONLY' THEN ?5 END
       FROM users u WHERE u.id IN (${recipients}) AND (${guardSql})`,
    )
    .bind(notice.issueId, notice.type, notice.title, notice.body, notice.now, ...guard.params);
}

export type EscalationLog = { issueId: string; contactId: string; tier: number; channel: string; triggeredBy: 'AUTO_SLA' | 'USER_TAP'; now: number };

export const escalationLogStatement = (db: D1Database, log: EscalationLog, guard: Condition = ALWAYS): D1PreparedStatement =>
  insertWhere(
    db,
    'escalation_logs',
    { id: crypto.randomUUID(), issue_id: log.issueId, contact_id: log.contactId, tier: log.tier, channel: log.channel, triggered_by: log.triggeredBy, created_at: log.now },
    guard,
  );
