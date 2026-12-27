import { describe, expect, it } from 'vitest';
import { ISSUE_STATUSES } from './constants';
import { duplicatesQuerySchema, verifySchema } from './issue-detail-schemas';
import { canTransition, progressStage, relatedCategories, TRANSITIONS } from './lifecycle';

describe('FR-14 transition matrix', () => {
  it('covers all 7 states, never self-loops, and makes Archived terminal', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual([...ISSUE_STATUSES].sort());
    for (const from of ISSUE_STATUSES) expect(TRANSITIONS[from]).not.toContain(from);
    expect(TRANSITIONS.Archived).toEqual([]);
  });

  it('only reopens from Resolved and never returns to Open', () => {
    for (const from of ISSUE_STATUSES) {
      expect(canTransition(from, 'Reopened')).toBe(from === 'Resolved');
      expect(canTransition(from, 'Open')).toBe(false);
    }
  });

  it('maps statuses onto the 3-stage citizen progress bar', () => {
    expect(ISSUE_STATUSES.map(progressStage)).toEqual(['reported', 'in_progress', 'in_progress', 'in_progress', 'resolved', 'reported', 'archived']);
  });
});

describe('FR-11 linked categories', () => {
  it('links washrooms with water and cleaning both ways, but not water with cleaning', () => {
    expect(relatedCategories('WATER_SUPPLY').sort()).toEqual(['WASHROOM', 'WATER_SUPPLY']);
    expect(relatedCategories('WASHROOM').sort()).toEqual(['CLEANING', 'WASHROOM', 'WATER_SUPPLY']);
    expect(relatedCategories('PEST')).toEqual(['PEST']);
  });
});

describe('Part 4 schemas', () => {
  it('accepts only well-formed place ids', () => {
    const ok = (placeId: string) => duplicatesQuerySchema.safeParse({ placeId, category: 'WIFI_NETWORK' }).success;
    expect(ok('K18-A-03-W1')).toBe(true);
    for (const bad of ['K18-A-3-W1', 'LH-A-03-W1', 'K18-A-03-X1', 'K18-A-03-W1; --', '']) expect(ok(bad)).toBe(false);
  });

  it('requires a note to dispute a fix', () => {
    expect(verifySchema.safeParse({ verdict: 'STILL_BROKEN' }).success).toBe(false);
    expect(verifySchema.safeParse({ verdict: 'STILL_BROKEN', note: 'still leaking' }).success).toBe(true);
    expect(verifySchema.safeParse({ verdict: 'VERIFIED' }).success).toBe(true);
  });
});
