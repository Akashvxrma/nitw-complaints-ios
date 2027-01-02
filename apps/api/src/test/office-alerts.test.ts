// Office emails: owed until sent, one digest per office, and only ever to a checked address.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationSender, Outbound } from '../features/notifications/sender';
import { deliverOfficeAlerts } from '../features/notifications/office-delivery';
import * as slaRepo from '../features/sla/repository';
import { runSlaSweep } from '../features/sla/sweep';
import { logger } from '../shared/logger';
import { issueRow } from './lifecycle-helpers';
import { setup, water, type World } from './part5-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

const HOUR = 3600_000;
let world: World;
let sent: Outbound[] = [];
let down = false;
const sender: NotificationSender = {
  channel: 'EMAIL_RESEND',
  send: async (message) => {
    if (down && message.officeEmails) throw new Error('Email provider answered 500');
    if (message.officeEmails) sent.push(message);
  },
};
const owed = () => world.test.db.prepare('SELECT count(*) AS n FROM office_alerts WHERE sent_at IS NULL').first<number>('n');
/** An overdue complaint, and a time just past its deadline. */
async function overdue(title: string) {
  const { publicId } = await water(world, { title });
  return { publicId, late: (await issueRow(world.test.db, publicId))!.sla_due_at! + 60_000 };
}

beforeAll(async () => {
  world = await setup();
});
beforeEach(async () => {
  [sent, down] = [[], false];
  await world.test.db.batch([
    world.test.db.prepare("UPDATE issues SET status = 'Archived'"),
    world.test.db.prepare('DELETE FROM office_alerts'),
    world.test.db.prepare("UPDATE escalation_contacts SET email = 'warden@nitw.ac.in', verified_at = 1 WHERE tier = 2"),
  ]);
});
afterAll(() => world.test.dispose());

describe('office alerts', () => {
  it('retries a failed email on the next run, and sends it once', async () => {
    const { publicId, late } = await overdue('Dry tap');
    down = true;
    await runSlaSweep(world.config, late, sender);
    expect((await issueRow(world.test.db, publicId))!.escalation_tier).toBe(2);
    expect(await owed()).toBe(1);

    down = false;
    await runSlaSweep(world.config, late + 15 * 60_000, sender);
    await runSlaSweep(world.config, late + 30 * 60_000, sender);
    expect(sent).toEqual([{ type: 'SLA_ESCALATED', title: '1 overdue hostel complaint(s)', body: `${publicId} (Tier 2): Dry tap`, officeEmails: ['warden@nitw.ac.in'] }]);
    expect(await owed()).toBe(0);
  });

  it('puts every overdue complaint of an office in one message', async () => {
    await overdue('One');
    const { late } = await overdue('Two');
    await runSlaSweep(world.config, late, sender);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.split('\n')).toHaveLength(2);
  });

  it('owes nothing to an address nobody has checked, and gives up after three days', async () => {
    await world.test.db.prepare('UPDATE escalation_contacts SET verified_at = NULL').run();
    const { late } = await overdue('Unchecked');
    await runSlaSweep(world.config, late, sender);
    expect(await owed()).toBe(0);

    await world.test.db.prepare('UPDATE escalation_contacts SET verified_at = 1 WHERE tier = 2').run();
    const second = await overdue('Too late');
    down = true;
    await runSlaSweep(world.config, second.late, sender);
    down = false;
    await deliverOfficeAlerts(world.config, sender, second.late + 73 * HOUR);
    expect(sent).toEqual([]);
  });

  it('escalates the rest when one complaint fails', async () => {
    const first = await overdue('Breaks');
    const second = await overdue('Still goes');
    const real = slaRepo.applyEscalation;
    const spy = vi.spyOn(slaRepo, 'applyEscalation').mockImplementationOnce(() => Promise.reject(new Error('D1 hiccup'))).mockImplementation(real);
    await runSlaSweep(world.config, second.late, sender);
    spy.mockRestore();
    const tiers = await Promise.all([first, second].map(async ({ publicId }) => (await issueRow(world.test.db, publicId))!.escalation_tier));
    expect(tiers.sort()).toEqual([1, 2]);
    expect(sent).toHaveLength(1);
  });
});
