import type { Scorecard, WeekPoint } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { duration, lastMonth, verdict } from './verdict';

const score = (patch: Partial<Scorecard>): Scorecard => ({
  total: 20, open: 5, resolved: 15, overdue: 0, overduePct: 0, closedSample: 15, medianAckHours: 3, medianResolveHours: 20,
  slaMetPct: 80, verifiedPct: null, reopenPct: null, ...patch,
});
const weeks = (...points: [number, number][]): WeekPoint[] => points.map(([opened, resolved], i) => ({ weekStart: `2026-01-0${i + 1}`, opened, resolved }));

describe('verdict', () => {
  it('leads with what is late', () => {
    expect(verdict(score({ overdue: 3 }))).toBe('3 repairs are late.');
    expect(verdict(score({ overdue: 1 }))).toBe('One repair is late.');
    expect(verdict(score({}))).toBe('Every repair is still on time.');
  });
  it('tells an empty hostel from a finished one', () => {
    expect(verdict(score({ total: 0, open: 0 }))).toBe('Nothing has been reported yet.');
    expect(verdict(score({ open: 0 }))).toBe('Everything reported so far is fixed.');
  });
});

describe('the last four full weeks', () => {
  it('leave out the running week and older ones', () => {
    expect(lastMonth(weeks([50, 0], [2, 1], [2, 1], [2, 1], [2, 1], [99, 0]))).toEqual({ reported: 8, fixed: 4, words: 'Not yet. More was reported than fixed.' });
  });
  it('say which way it goes', () => {
    expect(lastMonth(weeks([0, 2], [0, 0])).words).toBe('Yes. More was fixed than reported.');
    expect(lastMonth(weeks([1, 1], [0, 0])).words).toBe('Steady. As much was fixed as reported.');
    expect(lastMonth(weeks([0, 0], [4, 4])).words).toBe('Nothing was reported or fixed.');
  });
});

describe('duration', () => {
  it('speaks in hours, then days, and stays silent on a small sample', () => {
    expect([duration(0.4, 9), duration(1, 9), duration(47, 9), duration(72, 9)]).toEqual(['Under an hour', '1 hour', '47 hours', '3 days']);
    expect(duration(null, 2)).toBe('Not enough repairs yet');
  });
});
