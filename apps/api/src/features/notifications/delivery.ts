// Drains the outbound side of `notifications`. Rows are claimed atomically before sending, so two runs
// never send the same one, and handed back if the sender fails.
import { MASS_OUTAGE_OBSERVATIONS } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { logger } from '../../shared/logger';
import * as repo from './delivery-repository';
import { notificationSender, type Outbound } from './sender';

const BROADCAST_SIZE = 100;

type Batch = { message: Outbound; rowIds: string[] };

/** Mass outages: one broadcast per identical message; otherwise one send per recipient. */
function instantBatches(rows: repo.PendingRow[]): Batch[] {
  const batches: Batch[] = [];
  const broadcasts = new Map<string, Batch>();
  for (const row of rows) {
    const mass = (row.upvote_count ?? 0) > MASS_OUTAGE_OBSERVATIONS;
    const key = `${row.issue_id}|${row.type}|${row.title}|${row.body}`;
    let batch = mass ? broadcasts.get(key) : undefined;
    if (!batch || batch.rowIds.length >= BROADCAST_SIZE) {
      batch = { message: { type: row.type, title: row.title, body: row.body, userIds: [] }, rowIds: [] };
      batches.push(batch);
      if (mass) broadcasts.set(key, batch);
    }
    batch.message.userIds!.push(row.user_id);
    batch.rowIds.push(row.id);
  }
  return batches;
}

/** FR-25 Daily Digest: one message per user summarising everything still owed. */
function digestBatches(rows: repo.PendingRow[]): Batch[] {
  const byUser = new Map<string, repo.PendingRow[]>();
  for (const row of rows) byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row]);
  return [...byUser].map(([userId, mine]) => ({
    message: {
      type: mine[0]!.type,
      title: `Your hostel digest: ${mine.length} update${mine.length === 1 ? '' : 's'}`,
      body: mine.map((r) => r.title).join('\n'),
      userIds: [userId],
    },
    rowIds: mine.map((r) => r.id),
  }));
}

/**
 * Never throws: the in-app inbox is already written, so a failed send must not fail the user's request.
 * `before` leaves for later what was written from then on (the daily digest's cut-off).
 */
export async function deliverPending(
  config: Config,
  frequency: 'INSTANT' | 'DAILY_DIGEST' = 'INSTANT',
  sender = notificationSender(config),
  before = Number.MAX_SAFE_INTEGER,
) {
  try {
    const rows = await repo.claimPending(config.DB, frequency, Date.now(), before);
    const batches = frequency === 'INSTANT' ? instantBatches(rows) : digestBatches(rows);
    const failed: string[] = [];
    for (const { message, rowIds } of batches) {
      try {
        await sender.send(message);
      } catch (error) {
        failed.push(...rowIds);
        logger.error('notification send failed; will retry', { type: message.type, error: String(error) });
      }
    }
    if (failed.length) await repo.release(config.DB, failed);
  } catch (error) {
    logger.error('notification delivery failed', { frequency, error: String(error) });
  }
}
