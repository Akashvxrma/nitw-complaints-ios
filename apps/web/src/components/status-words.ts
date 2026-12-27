import type { IssueStatus, SlaProgress } from '@complaints/shared';

/** The one public vocabulary for the seven statuses: tags, bands and filters all use it. */
export const STATUS_WORDS: Record<IssueStatus, string> = {
  Open: 'Waiting for staff',
  Acknowledged: 'Seen by staff',
  'Under review': 'Being checked',
  'In progress': 'Being fixed',
  Resolved: 'Fixed',
  Reopened: 'Broken again',
  Archived: 'Closed',
};

export type Tone = 'wait' | 'doing' | 'late' | 'fixed' | 'shut';

const TONES: Record<IssueStatus, Tone> = {
  Open: 'wait', Acknowledged: 'doing', 'Under review': 'doing', 'In progress': 'doing', Resolved: 'fixed', Reopened: 'late', Archived: 'shut',
};

export const toneOf = (status: IssueStatus, sla?: SlaProgress | null): Tone =>
  sla && !sla.closed && !sla.pausedUntil && sla.state === 'OVERDUE' ? 'late' : TONES[status];

const DAY_MS = 86_400_000;
const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** "due tomorrow", "3 days late", or null when no clock is running. */
export function dueWords(sla: SlaProgress | null | undefined, now = Date.now()): string | null {
  if (!sla || sla.closed) return null;
  if (sla.pausedUntil) return 'waiting for parts';
  if (sla.state === 'OVERDUE') {
    const hours = Math.max(1, Math.abs(sla.remainingHours));
    return `${hours >= 48 ? count(Math.floor(hours / 24), 'day') : count(hours, 'hour')} late`;
  }
  const days = Math.round((midnight(sla.dueAt) - midnight(now)) / DAY_MS);
  if (days <= 0) return 'due today';
  return days === 1 ? 'due tomorrow' : `due in ${count(days, 'day')}`;
}
