// Cron entry point (every 15 minutes, see wrangler.jsonc).
import type { ScheduledController } from '@cloudflare/workers-types';
import { loadConfig, type Bindings } from '../../shared/config';
import { logger } from '../../shared/logger';
import { purgeOfficeAlerts } from '../../shared/db/office-alerts';
import { purgeExpiredCounters } from '../../shared/rate-limit';
import { forgetClosedAccounts } from '../account/repository';
import { deliverPending } from '../notifications/delivery';
import { notificationSender } from '../notifications/sender';
import { purgeOrphanUploads } from '../uploads/orphans';
import { runSlaSweep } from './sweep';

/** The once-a-day run (Daily Digests and clearing out): 02:30 UTC is 08:00 IST. */
export const isDigestRun = (scheduledTime: number) => {
  const at = new Date(scheduledTime);
  return at.getUTCHours() === 2 && at.getUTCMinutes() === 30;
};

/** Every step runs even if one before it failed; the run is then reported as failed, so it shows in Cloudflare. */
export async function scheduled(controller: ScheduledController, env: Bindings): Promise<void> {
  const failed: string[] = [];
  const step = async (name: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      failed.push(name);
      logger.error('scheduled step failed', { step: name, cron: controller.cron, error: String(error) });
    }
  };
  const config = loadConfig(env);
  const sender = notificationSender(config);
  await step('sla sweep', () => runSlaSweep(config, Date.now(), sender));
  if (isDigestRun(controller.scheduledTime)) {
    await step('daily digest', () => deliverPending(config, 'DAILY_DIGEST', sender));
    await step('purge', async () => {
      const [counters, alerts, accounts] = [await purgeExpiredCounters(config.DB), await purgeOfficeAlerts(config.DB), await forgetClosedAccounts(config.DB)];
      logger.info('expired rows purged', { counters, alerts, accounts });
    });
    await step('unused uploads', async () => logger.info('unused uploads purged', { files: await purgeOrphanUploads(config) }));
  }
  if (failed.length) throw new Error(`Scheduled run failed: ${failed.join(', ')}`);
}
