import { describe, expect, it } from 'vitest';
import { feedQuerySchema, hotScore } from './feed-schemas';
import { roleAssignmentSchema } from './role-schemas';

const HOUR = 3600_000;

describe('hot order', () => {
  it('rewards votes, ages out, and gives severe reports a head start', () => {
    expect(hotScore(10, 'low', 0, HOUR)).toBeGreaterThan(hotScore(2, 'low', 0, HOUR));
    expect(hotScore(10, 'low', 0, HOUR)).toBeGreaterThan(hotScore(10, 'low', 0, 48 * HOUR));
    expect(hotScore(1, 'high', 0, HOUR)).toBeGreaterThan(hotScore(1, 'low', 0, HOUR));
  });
  it('survives a clock that runs behind', () => expect(Number.isFinite(hotScore(1, 'low', 5000, 0))).toBe(true));
});

describe('feed query', () => {
  it('defaults to hot, open reports and rejects unknown hostels', () => {
    expect(feedQuerySchema.parse({})).toMatchObject({ sort: 'hot', state: 'open' });
    expect(feedQuerySchema.safeParse({ hostel: 'DASA' }).success).toBe(false);
  });
});

describe('role scope', () => {
  const ok = (v: object) => roleAssignmentSchema.safeParse(v).success;
  it('requires exactly the scope each role uses', () => {
    expect(ok({ role: 'WARDEN', assignedHostels: ['K18'] })).toBe(true);
    expect(ok({ role: 'WARDEN' })).toBe(false);
    expect(ok({ role: 'RESOLVER', assignedHostels: ['K18'] })).toBe(false);
    expect(ok({ role: 'RESOLVER', assignedHostels: ['K18'], assignedCategories: ['LIFT'] })).toBe(true);
    expect(ok({ role: 'STUDENT', assignedHostels: ['K18'] })).toBe(false);
    expect(ok({ role: 'ADMIN' })).toBe(true);
  });
});
