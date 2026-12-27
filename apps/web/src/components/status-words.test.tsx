import type { SlaProgress } from '@complaints/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusBand } from './StatusBand';
import { dueWords, toneOf } from './status-words';

const now = new Date(2026, 11, 27, 15).getTime();
const sla = (over: Partial<SlaProgress>): SlaProgress => ({
  state: 'ON_TRACK', elapsedHours: 1, remainingHours: 10, dueAt: now, pausedUntil: null, closed: false, escalationTier: 1, ...over,
});

describe('dueWords', () => {
  it('counts calendar days, not 24-hour spans', () => {
    expect(dueWords(sla({ dueAt: new Date(2026, 11, 27, 23).getTime() }), now)).toBe('due today');
    expect(dueWords(sla({ dueAt: new Date(2026, 11, 28, 1).getTime() }), now)).toBe('due tomorrow');
    expect(dueWords(sla({ dueAt: new Date(2027, 0, 1, 9).getTime() }), now)).toBe('due in 5 days');
  });
  it('says how late, in hours below two days', () => {
    expect(dueWords(sla({ state: 'OVERDUE', remainingHours: 0 }), now)).toBe('1 hour late');
    expect(dueWords(sla({ state: 'OVERDUE', remainingHours: -47 }), now)).toBe('47 hours late');
    expect(dueWords(sla({ state: 'OVERDUE', remainingHours: -73 }), now)).toBe('3 days late');
  });
  it('has no deadline to give once closed, and none running while paused', () => {
    expect(dueWords(null, now)).toBeNull();
    expect(dueWords(sla({ closed: true }), now)).toBeNull();
    expect(dueWords(sla({ pausedUntil: now + 1 }), now)).toBe('waiting for parts');
  });
});

describe('toneOf', () => {
  it('turns late only while the clock runs', () => {
    expect(toneOf('In progress')).toBe('doing');
    expect(toneOf('In progress', sla({ state: 'OVERDUE' }))).toBe('late');
    expect(toneOf('In progress', sla({ state: 'OVERDUE', pausedUntil: now }))).toBe('doing');
    expect(toneOf('Resolved', sla({ state: 'OVERDUE', closed: true }))).toBe('fixed');
  });
});

describe('StatusBand (NFR-05: words, not colour alone)', () => {
  it('says how the clock stands', () => {
    const text = (over: Partial<SlaProgress>) => renderToStaticMarkup(<StatusBand status="In progress" sla={sla(over)} />);
    expect(text({ state: 'OVERDUE', remainingHours: -43 })).toContain('43 hours late');
    expect(text({ pausedUntil: now + 1 })).toContain('waiting for parts');
  });
});
