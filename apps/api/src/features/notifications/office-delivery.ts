// Sends what offices are owed. A failed send stays owed: its claim lapses, and a later check tries again.
import type { Config } from '../../shared/config';
import { claimOfficeAlerts, findOwedAlerts, markSent, type ClaimedAlert } from '../../shared/db/office-alerts';
import { logger } from '../../shared/logger';
import { notificationSender, type Outbound } from './sender';

/** Each message is one external request (the free plan allows 50 an invocation) and costs a little of its 10 ms of CPU. */
export const MAX_MESSAGES = 10;

/** One message per office for overdue complaints, however many slipped; anything else goes on its own. */
function messages(rows: ClaimedAlert[]): { message: Outbound; ids: string[] }[] {
  const overdue = new Map<string, ClaimedAlert[]>();
  const out: { message: Outbound; ids: string[] }[] = [];
  for (const row of rows) {
    if (row.type === 'SLA_ESCALATED') overdue.set(row.contact_id, [...(overdue.get(row.contact_id) ?? []), row]);
    else out.push({ message: { type: row.type, title: row.title, body: row.body, officeEmails: [row.email] }, ids: [row.id] });
  }
  for (const mine of overdue.values()) {
    out.push({
      message: { type: 'SLA_ESCALATED', title: `${mine.length} overdue hostel complaint(s)`, body: mine.map((r) => r.title).join('\n'), officeEmails: [mine[0]!.email] },
      ids: mine.map((r) => r.id),
    });
  }
  return out;
}

/** Never throws: the change it reports has already been saved. */
export async function deliverOfficeAlerts(config: Config, sender = notificationSender(config), now = Date.now()): Promise<void> {
  try {
    const owed = await findOwedAlerts(config.DB, now);
    if (!owed.length) return;
    // Only what this run will send is claimed; the rest stays as it was for the next one.
    const picked = messages(owed).slice(0, MAX_MESSAGES).flatMap((m) => m.ids);
    const claimed = await claimOfficeAlerts(config.DB, picked, now);
    for (const { message, ids } of messages(owed.filter((r) => claimed.has(r.id)))) {
      try {
        await sender.send(message);
      } catch (error) {
        logger.error('office alert failed; will retry', { type: message.type, error: String(error) });
        continue;
      }
      await markSent(config.DB, ids, now);
    }
  } catch (error) {
    logger.error('office alert delivery failed', { error: String(error) });
  }
}
