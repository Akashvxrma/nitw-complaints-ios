// One upvote per resident per complaint, whatever the retries, and a count that always equals the rows.
import type { UpvoteResult } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../shared/logger';
import { createTestDb } from './d1';
import { fileIssue, insertIssueRow, issueRow, makeEnv, makeUser, row, upvote, type TestUser } from './lifecycle-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let test: Awaited<ReturnType<typeof createTestDb>>;
let env: ReturnType<typeof makeEnv>;
let reporter: TestUser;
let publicId: string;
beforeAll(async () => {
  test = await createTestDb();
  env = makeEnv(test.db);
  reporter = await makeUser(env, 'STUDENT');
  publicId = await fileIssue(env, reporter);
});
afterAll(() => test.dispose());

const cast = async (user: TestUser, id: string, method: 'POST' | 'DELETE' = 'POST') => {
  const res = await upvote(env, user.token, id, method);
  expect(res.status).toBe(200);
  return (await res.json()) as UpvoteResult;
};
/** Fails if the stored count and the rows ever differ. */
const count = async (id = publicId) => {
  const issue = (await issueRow(test.db, id))!;
  expect((await row<{ n: number }>(test.db, 'SELECT count(*) AS n FROM issue_upvotes WHERE issue_id = ?', issue.id))!.n).toBe(issue.upvote_count);
  return issue.upvote_count;
};

describe('upvote', () => {
  it('starts with the reporter’s own, toggles, and is idempotent both ways', async () => {
    const voter = await makeUser(env, 'STUDENT');
    expect(await count()).toBe(1);
    expect(await cast(voter, publicId)).toEqual({ upvotes: 2, hasUpvoted: true });
    expect(await cast(voter, publicId)).toEqual({ upvotes: 2, hasUpvoted: true });
    expect(await cast(reporter, publicId)).toEqual({ upvotes: 2, hasUpvoted: true }); // already theirs
    expect(await cast(voter, publicId, 'DELETE')).toEqual({ upvotes: 1, hasUpvoted: false });
    expect(await cast(voter, publicId, 'DELETE')).toEqual({ upvotes: 1, hasUpvoted: false });
    expect(await count()).toBe(1);
  });

  it('counts one person once and many people exactly, all at the same time', async () => {
    const id = await fileIssue(env, await makeUser(env, 'STUDENT'));
    const eager = await makeUser(env, 'STUDENT');
    await Promise.all(Array.from({ length: 8 }, () => cast(eager, id)));
    expect(await count(id)).toBe(2);
    const crowd = await Promise.all(Array.from({ length: 12 }, () => makeUser(env, 'STUDENT')));
    await Promise.all(crowd.map((u) => cast(u, id)));
    expect(await count(id)).toBe(14);
    await Promise.all(crowd.slice(0, 5).map((u) => cast(u, id, 'DELETE')));
    expect(await count(id)).toBe(9);
  });

  it('cannot store a second vote for the same person even past the service', async () => {
    const issue = (await issueRow(test.db, publicId))!;
    const mine = (await row<{ voter_hmac: string }>(test.db, 'SELECT voter_hmac FROM issue_upvotes WHERE issue_id = ?', issue.id))!;
    await expect(test.db.prepare('INSERT INTO issue_upvotes (issue_id, voter_hmac, created_at) VALUES (?, ?, 1)').bind(issue.id, mine.voter_hmac).run()).rejects.toThrow(/UNIQUE/);
  });

  it('is for residents of the hostel, while the complaint is open', async () => {
    for (const [role, scope] of [['RESOLVER', { hostels: ['K18'], categories: ['WIFI_NETWORK'] }], ['WARDEN', { hostels: ['K18'] }], ['ADMIN', {}]] as const) {
      const staff = await makeUser(env, role, { hostels: [...('hostels' in scope ? scope.hostels : [])], categories: [...('categories' in scope ? scope.categories : [])] });
      expect((await upvote(env, staff.token, publicId)).status, role).toBe(403);
    }
    expect((await upvote(env, (await makeUser(env, 'STUDENT', { room: null })).token, publicId)).status).toBe(403);
    expect((await upvote(env, (await makeUser(env, 'STUDENT', { room: 'MEGA-A-01-R1' })).token, publicId)).status).toBe(404);
    const voter = await makeUser(env, 'STUDENT');
    for (const status of ['Resolved', 'Archived']) {
      const closed = await insertIssueRow(test.db, { status, upvotes: 3, resolvedAt: 1 });
      expect((await upvote(env, voter.token, closed)).status, status).toBe(409);
      expect(await count(closed)).toBe(3);
    }
  });

  it('is rate limited', async () => {
    const spammer = await makeUser(env, 'STUDENT');
    const statuses: number[] = [];
    for (let i = 0; i < 121; i++) statuses.push((await upvote(env, spammer.token, publicId, i % 2 ? 'DELETE' : 'POST')).status);
    expect(statuses.slice(0, 120).every((s) => s === 200)).toBe(true);
    expect(statuses[120]).toBe(429);
  }, 30_000); // 121 real requests
});
