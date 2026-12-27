// The numbers behind the metrics page, by hand.
import { describe, expect, it } from 'vitest';
import { median, partScore, scorecard, weeklySeries, weekStart, worstFirst, type MetricRow } from './metrics';

const HOUR = 3600_000;
const NOW = Date.UTC(2026, 7, 19, 12); // a Wednesday
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR);
const open = (f: Partial<MetricRow> = {}): MetricRow => ({
  status: 'Open', createdAt: at(10), acknowledgedAt: null, resolvedAt: null, verifiedAt: null, reopenCount: 0, slaDueAt: at(-10), slaPausedUntil: null, ...f,
});
/** Filed 100 h ago, fixed after this many hours, with 48 h allowed. */
const fixed = (hours: number, f: Partial<MetricRow> = {}): MetricRow =>
  open({ status: 'Resolved', createdAt: at(100), acknowledgedAt: at(99), resolvedAt: at(100 - hours), slaDueAt: at(52), ...f });

describe('scorecard', () => {
  it('has nothing to say about nothing', () => {
    expect(scorecard([], NOW)).toEqual({
      total: 0, open: 0, resolved: 0, overdue: 0, overduePct: null, closedSample: 0, medianAckHours: null, medianResolveHours: null, slaMetPct: null, verifiedPct: null, reopenPct: null,
    });
  });

  it('counts overdue among the open only, and not while waiting for parts', () => {
    const rows = [open(), open({ slaDueAt: at(1) }), open({ slaDueAt: at(1), slaPausedUntil: at(-5) }), open({ slaDueAt: at(1), slaPausedUntil: at(0.5) }), fixed(90)];
    expect(scorecard(rows, NOW)).toMatchObject({ total: 5, open: 4, resolved: 1, overdue: 2, overduePct: 50 });
  });

  it('gives medians and deadline share from five closed', () => {
    const rows = [fixed(10), fixed(20), fixed(30), fixed(60)];
    expect(scorecard(rows, NOW)).toMatchObject({ closedSample: 4, medianResolveHours: null, medianAckHours: null, slaMetPct: null });
    expect(scorecard([...rows, fixed(70, { verifiedAt: at(1), reopenCount: 1 })], NOW)).toMatchObject({
      closedSample: 5, medianResolveHours: 30, medianAckHours: 1, slaMetPct: 60, verifiedPct: 20, reopenPct: 20,
    });
  });

  it('treats a reopened complaint as open that was once resolved', () => {
    const again = open({ status: 'Reopened', resolvedAt: at(5), reopenCount: 1 });
    expect(scorecard([again], NOW)).toMatchObject({ open: 1, resolved: 0, reopenPct: 100, verifiedPct: null });
  });

  it('medians: odd, even, rounded to a tenth, input untouched', () => {
    const values = [9, 1, 5];
    expect(median(values)).toBe(5);
    expect(values).toEqual([9, 1, 5]);
    expect(median([1, 2.25])).toBe(1.6);
    expect(median([])).toBeNull();
  });
});

it('ranks parts worst first', () => {
  const part = (label: string, rows: MetricRow[]) => partScore(label, label, rows, NOW);
  const parts = [part('quiet', []), part('fixed', [fixed(1), fixed(2)]), part('late', [open({ slaDueAt: at(1) })]), part('busy', [open(), open()]), part('one', [open()])];
  expect(parts.sort(worstFirst).map((p) => p.label)).toEqual(['busy', 'late', 'one', 'fixed', 'quiet']);
});

describe('weeks', () => {
  it('start on Monday, Indian time', () => {
    expect(weekStart(Date.UTC(2026, 7, 16, 18, 29))).toBe('2026-08-10'); // Sunday 23:59 IST
    expect(weekStart(Date.UTC(2026, 7, 16, 18, 30))).toBe('2026-08-17'); // Monday 00:00 IST
  });

  it('are twelve, ending now, each complaint in the week it was opened and the one it was resolved', () => {
    const series = weeklySeries([open(), fixed(10, { createdAt: at(24 * 8), resolvedAt: at(1) }), open({ createdAt: at(24 * 365) })], NOW);
    expect(series).toHaveLength(12);
    expect(series.at(-1)).toEqual({ weekStart: '2026-08-17', opened: 1, resolved: 1 });
    expect(series.at(-2)).toEqual({ weekStart: '2026-08-10', opened: 1, resolved: 0 });
    expect(series.reduce((n, p) => n + p.opened, 0)).toBe(2);
  });
});
