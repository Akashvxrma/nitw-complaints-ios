// FR-11: the same place first, then the same or a linked category on the same block and floor.
import type { DuplicateCandidate } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../shared/logger';
import { createTestDb } from './d1';
import { insertIssueRow, makeEnv, makeUser, type TestUser } from './lifecycle-helpers';
import { call, MEGA_WASHROOM } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let test: Awaited<ReturnType<typeof createTestDb>>;
let env: ReturnType<typeof makeEnv>;
let student: TestUser;
const DAY = 24 * 3600_000;
const WASHROOM = 'K18-A-04-W1';
const COOLER = 'K18-A-04-D1';

async function dupes(query: Record<string, string>, token: string | null = student.token) {
  const res = await call(env, token, 'GET', `/api/issues/duplicates?${new URLSearchParams(query)}`);
  return { status: res.status, candidates: res.ok ? ((await res.json()) as { candidates: DuplicateCandidate[] }).candidates : [] };
}
const ids = (c: DuplicateCandidate[]) => c.map((x) => x.title);

beforeAll(async () => {
  test = await createTestDb();
  env = makeEnv(test.db);
  student = await makeUser(env, 'STUDENT', { room: 'K18-A-04-R1' });
  const add = (title: string, f: Parameters<typeof insertIssueRow>[1]) => insertIssueRow(test.db, { title, ...f });
  await add('here', { placeId: WASHROOM });
  await add('here-resolved-10d', { placeId: WASHROOM, status: 'Resolved', resolvedAt: Date.now() - 10 * DAY, createdAt: Date.now() - 12 * DAY });
  await add('here-resolved-40d', { placeId: WASHROOM, status: 'Resolved', resolvedAt: Date.now() - 40 * DAY });
  await add('here-archived', { placeId: WASHROOM, status: 'Archived' });
  await add('here-pest', { placeId: WASHROOM, category: 'PEST' });
  await add('floor-popular', { placeId: COOLER, category: 'WATER_SUPPLY', upvotes: 9 });
  await add('floor-quiet', { placeId: COOLER, category: 'WATER_SUPPLY' });
  await add('upper-floor', { placeId: 'K18-A-05-W1' });
  await add('other-zone', { placeId: 'K18-B-04-W1' });
  await add('other-hostel', { placeId: MEGA_WASHROOM });
  await add('next-door', { placeId: 'K18-A-04-R2', category: 'FURNITURE' });
  await add('my-room', { placeId: 'K18-A-04-R1', category: 'FURNITURE' });
});
afterAll(() => test.dispose());

describe('GET /api/issues/duplicates', () => {
  it('puts the same place first, then the most upvoted of a linked category on the floor, capped at 3', async () => {
    const { candidates } = await dupes({ placeId: WASHROOM, category: 'WASHROOM' });
    expect(ids(candidates)).toEqual(['here', 'here-resolved-10d', 'floor-popular']);
    expect(candidates.map((c) => c.match)).toEqual(['same_place', 'same_place', 'same_floor']);
    expect(candidates[2]).toMatchObject({ upvotes: 9, hasUpvoted: false });
  });

  it('skips other categories, archived ones, those resolved over 30 days ago, other floors, zones and hostels', async () => {
    const titles = ids((await dupes({ placeId: COOLER, category: 'WASHROOM' })).candidates);
    expect(titles[0]).toBe('floor-popular');
    for (const absent of ['here-pest', 'here-archived', 'here-resolved-40d', 'upper-floor', 'other-zone', 'other-hostel']) expect(titles).not.toContain(absent);
    expect(ids((await dupes({ placeId: 'K18-A-05-W1', category: 'WASHROOM' })).candidates)).toEqual(['upper-floor']);
  });

  it('treats WATER_SUPPLY and WASHROOM as one linked group, and an unlinked category as its own', async () => {
    expect(ids((await dupes({ placeId: COOLER, category: 'WATER_SUPPLY' })).candidates)).toEqual(['floor-popular', 'floor-quiet', 'here']);
    expect(ids((await dupes({ placeId: WASHROOM, category: 'PEST' })).candidates)).toEqual(['here-pest']);
  });

  it('knows about my own room, never the one next door', async () => {
    expect(ids((await dupes({ placeId: 'K18-A-04-R1', category: 'FURNITURE' })).candidates)).toEqual(['my-room']);
    expect(ids((await dupes({ placeId: WASHROOM, category: 'FURNITURE' })).candidates)).toEqual([]);
    expect((await dupes({ placeId: 'K18-A-04-R2', category: 'FURNITURE' })).status).toBe(403);
    expect((await dupes({ placeId: MEGA_WASHROOM, category: 'WASHROOM' })).status).toBe(403);
  });

  it('validates the query, needs a resident, and leaks no reporter fields', async () => {
    expect((await dupes({ placeId: WASHROOM })).status).toBe(422);
    expect((await dupes({ placeId: '', category: 'WASHROOM' })).status).toBe(422);
    expect((await dupes({ placeId: 'K18-A-04-W99', category: 'WASHROOM' })).status).toBe(422);
    expect((await dupes({ placeId: WASHROOM, category: 'WASHROOM' }, null)).status).toBe(401);
    expect(JSON.stringify((await dupes({ placeId: WASHROOM, category: 'WASHROOM' })).candidates)).not.toMatch(/creator|reporter|hmac|placeId/i);
  });
});
