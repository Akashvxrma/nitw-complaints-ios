// FR-25 inbox and preferences, plus /my-reports.
import { NotFoundError, type MyIssue, type MyReports, type NotificationFrequency, type NotificationList } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { slaOf } from '../../shared/sla-view';
import { readableHostels, type Viewer } from '../../shared/viewer';
import * as repo from './repository';

const PAGE = 50;

export async function getInbox(config: Config, user: Viewer): Promise<NotificationList> {
  const hostels = readableHostels(user);
  const [rows, unread, frequency] = await Promise.all([
    repo.listNotifications(config.DB, user.id, hostels, PAGE),
    repo.countUnread(config.DB, user.id, hostels),
    repo.getFrequency(config.DB, user.id),
  ]);
  return {
    items: rows.map((r) => ({ ...r, readAt: r.readAt?.getTime() ?? null, createdAt: r.createdAt.getTime() })),
    unread,
    frequency: frequency ?? 'INSTANT',
  };
}

export async function readNotification(config: Config, user: Viewer, id: string) {
  if (!(await repo.markRead(config.DB, user.id, id))) throw new NotFoundError('Notification not found');
  return { ok: true as const };
}

export async function updatePreferences(config: Config, user: Viewer, frequency: NotificationFrequency) {
  await repo.setFrequency(config.DB, user.id, frequency);
  return { frequency };
}

type IssueRow = Awaited<ReturnType<typeof repo.findReported>>[number];
const toMine = (i: IssueRow): MyIssue => ({
  publicId: i.publicId, title: i.title, category: i.category, status: i.status, upvotes: i.upvoteCount,
  updatedAt: i.updatedAt.getTime(), sla: slaOf(i),
});
export async function getMyReports(config: Config, user: Viewer): Promise<MyReports> {
  const hostels = readableHostels(user);
  const [reported, watching] = await Promise.all([repo.findReported(config.DB, user.id, hostels, PAGE), repo.findWatching(config.DB, user.id, hostels, PAGE)]);
  return { reported: reported.map(toMine), watching: watching.map(toMine) };
}
