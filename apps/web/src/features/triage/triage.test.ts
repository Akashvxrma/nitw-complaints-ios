import type { SlaProgress } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { rowAfter } from './useRowFocus';
import { clockWords, doneMessage } from './words';

const sla = (over: Partial<SlaProgress>): SlaProgress => ({ state: 'ON_TRACK', elapsedHours: 1, remainingHours: 72, dueAt: 0, pausedUntil: null, closed: false, escalationTier: 1, ...over });

describe('clockWords', () => {
  it.each([
    [null, 'No deadline', 'none'],
    [sla({}), '3 days left', 'fine'],
    [sla({ state: 'DUE_SOON', remainingHours: 1 }), '1 hour left', 'soon'],
    [sla({ state: 'DUE_SOON', remainingHours: 0 }), 'Under an hour left', 'soon'],
    [sla({ state: 'OVERDUE', remainingHours: -47 }), '47 hours late', 'late'],
    [sla({ state: 'OVERDUE', remainingHours: -50 }), '2 days late', 'late'],
    [sla({ state: 'OVERDUE', remainingHours: -50, closed: true }), 'Closed after the deadline', 'none'],
  ] as const)('%#: %s', (progress, words, state) => {
    const clock = clockWords(progress);
    expect(`${clock.figure} ${clock.rest}`.trim()).toBe(words);
    expect(clock.state).toBe(state);
  });

  it('says a paused deadline is paused, even when it was overdue', () => {
    expect(clockWords(sla({ state: 'OVERDUE', remainingHours: -5, pausedUntil: Date.UTC(2026, 0, 4, 12) }))).toMatchObject({ figure: 'Paused', state: 'paused' });
  });
});

describe('doneMessage', () => {
  const acknowledge = { kind: 'acknowledge', publicIds: ['a', 'b'] } as const;
  it('counts what was acknowledged, not what was asked for', () => {
    expect(doneMessage({ ...acknowledge, publicIds: ['a', 'b'] }, { acknowledged: ['a', 'b'], skipped: [] })).toBe('2 reports acknowledged');
    expect(doneMessage({ ...acknowledge, publicIds: ['a', 'b'] }, { acknowledged: ['a'], skipped: ['b'] })).toBe('1 report acknowledged, 1 had already moved on');
    expect(doneMessage({ ...acknowledge, publicIds: ['a'] }, { acknowledged: [], skipped: ['a'] })).toBe('Nothing to acknowledge: 1 report had already moved on');
  });
  it('tells starting work from resolving', () => {
    const input = { note: '', instantFix: false, afterMedia: [], emergencyOverride: false };
    expect(doneMessage({ kind: 'status', publicId: 'X', input: { ...input, to: 'In progress' } }, null)).toBe('Work started on X');
    expect(doneMessage({ kind: 'status', publicId: 'X', input: { ...input, to: 'Resolved' } }, null)).toBe('X marked fixed');
  });
});

describe('rowAfter', () => {
  it('goes to the next row, then the previous one, then nowhere', () => {
    expect(rowAfter(['a', 'b', 'c'], ['a', 'c'], 'b')).toBe('c');
    expect(rowAfter(['a', 'b', 'c'], ['a', 'b'], 'c')).toBe('b');
    expect(rowAfter(['a', 'b', 'c'], ['a'], 'b')).toBe('a'); // the next row went at the same time
    expect(rowAfter(['a'], [], 'a')).toBeNull();
    expect(rowAfter(['a'], ['a'], 'z')).toBeNull();
  });
});
