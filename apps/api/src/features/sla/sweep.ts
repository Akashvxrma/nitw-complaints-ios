// FR-24 automated escalation: >=100% of the SLA window reaches Tier 2, >=150% reaches Tier 3.
import { SLA } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { findContact, mailable } from '../../shared/db/contacts';
import { logger } from '../../shared/logger';
import { deliverPending } from '../notifications/delivery';
import { deliverOfficeAlerts } from '../notifications/office-delivery';
import { notificationSender } from '../notifications/sender';
import { applyEscalation, findOwedEscalation, type Overdue } from './repository';

/** A run has 10 ms of CPU on the free plan. The rest wait 15 minutes: 960 complaints a day. */
export const MAX_PER_RUN = 10;
/** Room to step over complaints that keep failing, so they cannot block the ones behind them. */
const CANDIDATES = 3 * MAX_PER_RUN;
const TIERS = [2, 3] as const;

const owedTiers = (issue: Overdue, now: number) => {
  const window = Math.max(issue.sla_due_at - issue.started_at, 1);
  const share = (now - issue.started_at) / window;
  // A missed run still alerts Tier 2 before Tier 3.
  return TIERS.filter((tier) => tier > issue.escalation_tier && share >= SLA.escalateAt[tier]);
};

/** Raises one complaint to every tier it is owed. */
async function escalate(config: Config, issue: Overdue, now: number, channel: string): Promise<number> {
  let raised = 0;
  for (const tier of owedTiers(issue, now)) {
    const contact = await findContact(config.DB, issue.hostel_code, issue.category, tier);
    if (!contact) logger.error('no escalation contact; tier raised without an office alert', { issue: issue.public_id, tier });
    const applied = await applyEscalation(config.DB, {
      tier,
      contactId: contact?.id ?? null,
      channel,
      history: {
        id: crypto.randomUUID(), issue_id: issue.id, event_type: 'ESCALATED', from_status: null, to_status: null,
        note: `SLA ${SLA.escalateAt[tier] * 100}% elapsed: escalated to Tier ${tier}${contact ? ` (${contact.roleTitle})` : ''}`,
        actor_role: null, actor_label: 'SLA monitor', created_at: now,
      },
      notice: { issueId: issue.id, type: 'SLA_ESCALATED', title: `Tier ${tier} escalation: ${issue.title}`, body: `${issue.public_id} is past its service deadline.`, now },
      officeLine: mailable(contact) ? `${issue.public_id} (Tier ${tier}): ${issue.title}` : null,
    });
    if (applied) raised++;
  }
  return raised;
}

export async function runSlaSweep(config: Config, now = Date.now(), sender = notificationSender(config)) {
  let escalated = 0;
  let done = 0;
  for (const issue of await findOwedEscalation(config.DB, now, CANDIDATES)) {
    if (done === MAX_PER_RUN) break;
    try {
      escalated += await escalate(config, issue, now, sender.channel);
      done++;
    } catch (error) {
      // One complaint that cannot be escalated must not hold up the ones behind it.
      logger.error('escalation failed; will retry', { issue: issue.public_id, error: String(error) });
    }
  }
  await deliverOfficeAlerts(config, sender, now);
  await deliverPending(config, 'INSTANT', sender);
  logger.info('sla sweep complete', { escalated });
  return { escalated };
}
