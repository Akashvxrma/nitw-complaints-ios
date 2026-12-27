import type { MyIssue, NotificationItem, SlaProgress } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { newsByReport, newsFirst, progressOf } from './progress';
import { tabForKey } from './Tabs';

const late: SlaProgress = { state: 'OVERDUE', elapsedHours: 100, remainingHours: -72, dueAt: 0, pausedUntil: null, closed: false, escalationTier: 1 };
const notice = (id: string, publicId: string | null, createdAt: number, readAt: number | null = null): NotificationItem =>
  ({ id, type: 'STATUS_CHANGE', title: id, body: '', publicId, readAt, createdAt });
const issue = (publicId: string) => ({ publicId }) as MyIssue;

describe('progressOf', () => {
  it('shows a late report as late only while it is running', () => {
    expect(progressOf({ status: 'In progress', sla: late })).toMatchObject({ steps: 2, deadline: '3 days past the deadline', late: true });
    expect(progressOf({ status: 'Resolved', sla: { ...late, closed: true } })).toMatchObject({ steps: 3, deadline: null, late: false });
  });
  it('explains a pause instead of showing a deadline', () => {
    const paused = progressOf({ status: 'Under review', sla: { ...late, pausedUntil: Date.UTC(2026, 0, 4, 12) } });
    expect(paused).toMatchObject({ deadline: null, late: false });
    expect(paused.next).toContain('Waiting for parts');
  });
  it('maps every status onto the three stages residents see', () => {
    const stage = (status: MyIssue['status']) => progressOf({ status, sla: null }).steps;
    expect((['Open', 'Reopened', 'Acknowledged', 'Under review', 'In progress', 'Resolved'] as const).map(stage)).toEqual([1, 1, 2, 2, 2, 3]);
  });
  it('has no stages for an archived report', () => expect(progressOf({ status: 'Archived', sla: null }).steps).toBe(0));
});

describe('news', () => {
  it('keeps unread notices by report, newest first, and lifts those reports to the top', () => {
    const news = newsByReport([notice('old', 'B', 1), notice('read', 'A', 5, 6), notice('new', 'B', 3), notice('loose', null, 9)]);
    expect([...news.keys()]).toEqual(['B']);
    expect(news.get('B')!.map((n) => n.id)).toEqual(['new', 'old']);
    expect(newsFirst([issue('A'), issue('B'), issue('C')], news).map((i) => i.publicId)).toEqual(['B', 'A', 'C']);
  });
});

it('moves between tabs with the arrow keys, wrapping at both ends', () => {
  expect(['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Tab'].map((key) => tabForKey(key, 0, 4))).toEqual([1, 3, 0, 3, null]);
  expect(tabForKey('ArrowRight', 3, 4)).toBe(0);
});
