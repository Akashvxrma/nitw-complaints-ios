// Email owed to hostel offices. A row joins the batch of the change it reports, so an alert exists exactly when the
// change does, and it stays until a send succeeds.
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { NotificationType } from '@complaints/shared';
import { insertWhere, type Condition } from './guarded';

const CLAIM_MS = 10 * 60_000; // a run that died mid-send gives its rows back after this
const GIVE_UP_MS = 3 * 24 * 3600_000; // older news is no longer worth an email; the complaint still shows it
const CANDIDATES = 100;

export type OfficeAlert = { contactId: string; type: NotificationType; title: string; body: string; now: number };
export type ClaimedAlert = { id: string; contact_id: string; type: NotificationType; title: string; body: string; email: string };

export const officeAlertStatement = (db: D1Database, { contactId, type, title, body, now }: OfficeAlert, guard: Condition): D1PreparedStatement =>
  insertWhere(db, 'office_alerts', { id: crypto.randomUUID(), contact_id: contactId, type, title, body, created_at: now, claimed_at: null, sent_at: null }, guard);

const claimable = (a: string) => `${a}sent_at IS NULL AND (${a}claimed_at IS NULL OR ${a}claimed_at <= ?1 - ${CLAIM_MS})`;

/**
 * What could be sent now: never-tried first, then the longest-waiting retry, so a failing address cannot hold up the
 * others. The address is read now: an admin may have corrected it.
 */
export async function findOwedAlerts(db: D1Database, now: number): Promise<ClaimedAlert[]> {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.contact_id, a.type, a.title, a.body, c.email FROM office_alerts a JOIN escalation_contacts c ON c.id = a.contact_id
       WHERE ${claimable('a.')} AND a.created_at > ?1 - ${GIVE_UP_MS} AND c.active = 1 AND c.verified_at IS NOT NULL AND c.email IS NOT NULL
       ORDER BY COALESCE(a.claimed_at, 0), a.created_at LIMIT ${CANDIDATES}`,
    )
    .bind(now)
    .all<ClaimedAlert>();
  return results;
}

/** Claimed in one statement, so two runs never send the same row. Returns the ids this run got. */
export async function claimOfficeAlerts(db: D1Database, ids: string[], now: number): Promise<Set<string>> {
  const { results } = await db
    .prepare(`UPDATE office_alerts SET claimed_at = ?1 WHERE id IN (SELECT value FROM json_each(?2)) AND ${claimable('')} RETURNING id`)
    .bind(now, JSON.stringify(ids))
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

export async function markSent(db: D1Database, ids: string[], now: number) {
  await db.prepare('UPDATE office_alerts SET sent_at = ? WHERE id IN (SELECT value FROM json_each(?))').bind(now, JSON.stringify(ids)).run();
}

/** Sent or given up on: neither is read again. */
export async function purgeOfficeAlerts(db: D1Database, now = Date.now()): Promise<number> {
  const { meta } = await db.prepare(`DELETE FROM office_alerts WHERE created_at <= ? - ${GIVE_UP_MS}`).bind(now).run();
  return meta.changes;
}
