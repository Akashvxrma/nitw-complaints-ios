// FR-20 scorecards. Pure: the whole hostel, each block, floor, category and washroom read the same numbers.
import { isClosed, MIN_SAMPLE, PULSE_WEEKS, type PartScore, type Scorecard, type WeekPoint } from '@complaints/shared';
import type { MetricRow as FullRow } from './db/metric-rows';

export type MetricRow = Pick<
  FullRow,
  'status' | 'createdAt' | 'acknowledgedAt' | 'resolvedAt' | 'verifiedAt' | 'reopenCount' | 'slaDueAt' | 'slaPausedUntil'
>;

const HOUR_MS = 3600_000;
const IST_MS = 5.5 * HOUR_MS;
const DAY_MS = 24 * HOUR_MS;

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Math.round(value * 10) / 10;
}

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

/** Past its deadline and not waiting for parts. Of open complaints only. */
const isOverdue = (r: MetricRow, now: number) => !!r.slaDueAt && r.slaDueAt.getTime() < now && !(r.slaPausedUntil && r.slaPausedUntil.getTime() > now);

export function scorecard(rows: MetricRow[], now = Date.now()): Scorecard {
  const open = rows.filter((r) => !isClosed(r.status));
  const closed = rows.filter((r) => isClosed(r.status) && r.resolvedAt);
  const everResolved = rows.filter((r) => r.resolvedAt);
  const overdue = open.filter((r) => isOverdue(r, now)).length;
  const enough = closed.length >= MIN_SAMPLE;
  const hours = (pick: (r: MetricRow) => Date | null) =>
    closed.flatMap((r) => (pick(r) ? [(pick(r)!.getTime() - r.createdAt.getTime()) / HOUR_MS] : []));
  const timed = closed.filter((r) => r.slaDueAt);
  return {
    total: rows.length,
    open: open.length,
    resolved: closed.length,
    overdue,
    overduePct: percent(overdue, open.length),
    closedSample: closed.length,
    medianAckHours: enough ? median(hours((r) => r.acknowledgedAt)) : null,
    medianResolveHours: enough ? median(hours((r) => r.resolvedAt)) : null,
    slaMetPct: enough ? percent(timed.filter((r) => r.resolvedAt! <= r.slaDueAt!).length, timed.length) : null,
    verifiedPct: percent(closed.filter((r) => r.verifiedAt).length, closed.length),
    reopenPct: percent(everResolved.filter((r) => r.reopenCount > 0).length, everResolved.length),
  };
}

/** One line per part, worst first. The median needs MIN_SAMPLE closed complaints in that part, like the whole. */
export function partScore(key: string, label: string, rows: MetricRow[], now: number): PartScore {
  const { total, open, overdue, medianResolveHours } = scorecard(rows, now);
  return { key, label, total, open, overdue, medianResolveHours };
}
export const worstFirst = (a: PartScore, b: PartScore) => b.open - a.open || b.overdue - a.overdue || b.total - a.total || a.label.localeCompare(b.label);

/** The Monday (local time, IST) of the week holding this instant, as YYYY-MM-DD. */
export function weekStart(ms: number): string {
  const local = new Date(ms + IST_MS);
  return new Date(local.getTime() - ((local.getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10);
}

/** The same Monday-to-Sunday IST weeks as a number, so no Date or string per row. Day 0 of the epoch was a Thursday. */
const weekNumber = (ms: number) => Math.floor((Math.floor((ms + IST_MS) / DAY_MS) + 3) / 7);

export function weeklySeries(rows: MetricRow[], now = Date.now()): WeekPoint[] {
  const weeks = new Map<number, WeekPoint>();
  for (let back = PULSE_WEEKS - 1; back >= 0; back--) {
    const at = now - back * 7 * DAY_MS;
    weeks.set(weekNumber(at), { weekStart: weekStart(at), opened: 0, resolved: 0 });
  }
  for (const row of rows) {
    const opened = weeks.get(weekNumber(row.createdAt.getTime()));
    if (opened) opened.opened += 1;
    const resolved = row.resolvedAt && weeks.get(weekNumber(row.resolvedAt.getTime()));
    if (resolved) resolved.resolved += 1;
  }
  return [...weeks.values()];
}
