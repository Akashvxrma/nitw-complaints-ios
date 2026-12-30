// Email owed to hostel offices. A row joins the batch of the change it reports, so an alert exists exactly when the
// change does, and it stays until a send succeeds.
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { NotificationType } from '@complaints/shared';
import { insertWhere, type Condition } from './guarded';

const CLAIM_MS = 10 * 60_000; // a run that died mid-send gives its rows back after this
const GIVE_UP_MS = 3 * 24 * 3600_000; // older news is no longer worth an email; the complaint still shows it
const PER_RUN = 100;

export type OfficeAlert = { contactId: string; type: NotificationType; title: string; body: string; now: number };
export type ClaimedAlert = { id: string; contact_id: string; type: NotificationType; title: string; body: string; email: string };

export const officeAlertStatement = (db: D1Database, { contactId, type, title, body, now }: OfficeAlert, guard: Condition): D1PreparedStatement =>
  insertWhere(db, 'office_alerts', { id: crypto.randomUUID(), contact_id: contactId, type, title, body, created_at: now, claimed_at: null, sent_at: null }, guard);

/** Claimed in one statement, so two runs never send the same row. The address is read now: an admin may have corrected it. */
export async function claimOfficeAlerts(db: D1Database, now: number): Promise<ClaimedAlert[]> {
  const { results } = await db
    .prepare(
      `UPDATE office_alerts SET claimed_at = ?1 WHERE id IN (
         SELECT a.id FROM office_alerts a JOIN escalation_contacts c ON c.id = a.contact_id
         WHERE a.sent_at IS NULL AND a.created_at > ?1 - ${GIVE_UP_MS} AND (a.claimed_at IS NULL OR a.claimed_at <= ?1 - ${CLAIM_MS})
           AND c.active = 1 AND c.verified_at IS NOT NULL AND c.email IS NOT NULL
         ORDER BY a.created_at LIMIT ${PER_RUN})
       RETURNING id, contact_id, type, title, body, (SELECT email FROM escalation_contacts WHERE id = contact_id) AS email`,
    )
    .bind(now)
    .all<ClaimedAlert>();
  return results;
}

const forIds = (db: D1Database, set: string, ids: string[], ...params: unknown[]) =>
  db.prepare(`UPDATE office_alerts SET ${set} WHERE id IN (SELECT value FROM json_each(?))`).bind(...params, JSON.stringify(ids)).run();
export const markSent = (db: D1Database, ids: string[], now: number) => forIds(db, 'sent_at = ?', ids, now);
export const releaseClaim = (db: D1Database, ids: string[]) => forIds(db, 'claimed_at = NULL', ids);

/** Sent or given up on: neither is read again. */
export async function purgeOfficeAlerts(db: D1Database, now = Date.now()): Promise<number> {
  const { meta } = await db.prepare(`DELETE FROM office_alerts WHERE created_at <= ? - ${GIVE_UP_MS}`).bind(now).run();
  return meta.changes;
}
