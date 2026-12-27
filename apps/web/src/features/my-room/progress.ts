// "What happened to my report?" in words. Pure.
import type { MyIssue, NotificationItem } from '@complaints/shared';
import { progressStage } from '@complaints/shared';
import { clockWords } from '../triage/words';

const STEPS = { reported: 1, in_progress: 2, resolved: 3, archived: 0 } as const;

type Progress = { steps: number; next: string; deadline: string | null; late: boolean };

const NEXT: Record<MyIssue['status'], string> = {
  Open: 'Sent to maintenance. Next, someone there acknowledges it.',
  Acknowledged: 'Maintenance has seen it. Next, work starts.',
  'Under review': 'Maintenance is checking what it needs. Next, work starts.',
  'In progress': 'Someone is working on it. Next, it is marked fixed with a photo or note.',
  Resolved: 'Marked as fixed. Open it to confirm, or to say it is still broken.',
  Reopened: 'The fix did not hold, so it is back with maintenance.',
  Archived: 'Closed without more work. Open it to see why.',
};

/** Stages reached (0 when archived), what happens next, and where the deadline stands. */
export function progressOf({ status, sla }: Pick<MyIssue, 'status' | 'sla'>): Progress {
  const clock = clockWords(sla);
  const running = sla !== null && !sla.closed;
  const parts = running && clock.state === 'paused';
  return {
    steps: STEPS[progressStage(status)],
    next: parts ? `Waiting for parts, ${clock.rest}. Work goes on after that.` : NEXT[status],
    deadline: !running || parts ? null : clock.state === 'late' ? `${clock.figure} past the deadline` : `Due in ${clock.figure.toLowerCase()}`,
    late: clock.state === 'late',
  };
}

/** Unread notices by report, newest first. */
export function newsByReport(items: readonly NotificationItem[]): Map<string, NotificationItem[]> {
  const news = new Map<string, NotificationItem[]>();
  for (const n of [...items].sort((a, b) => b.createdAt - a.createdAt)) {
    if (n.readAt === null && n.publicId) news.set(n.publicId, [...(news.get(n.publicId) ?? []), n]);
  }
  return news;
}

/** Reports with news come first; each group keeps the order it came in. */
export const newsFirst = (issues: readonly MyIssue[], news: ReadonlyMap<string, unknown>): MyIssue[] => [
  ...issues.filter((i) => news.has(i.publicId)),
  ...issues.filter((i) => !news.has(i.publicId)),
];
