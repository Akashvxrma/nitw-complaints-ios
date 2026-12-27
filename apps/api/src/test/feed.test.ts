// GET /api/feed: the three orders, stable paging, filters, and what a card says about the reader.
import { FEED_PAGE, hotScore, type FeedItem, type FeedPage, type Severity } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { decodeCursor } from '../features/feed/cursor';
import { getFeed } from '../features/feed/service';
import { loadConfig } from '../shared/config';
import { logger } from '../shared/logger';
import { loadViewer, type Viewer } from '../shared/viewer';
import { createTestDb } from './d1';
import { fileIssue, insertIssueRow, makeEnv, makeUser, upvote, type TestUser } from './lifecycle-helpers';
import { call } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

const HOUR = 3600_000;
const NOW = Date.now();
const TOTAL = 50;
type Seeded = { publicId: string; upvotes: number; severity: Severity; createdAt: number };

let test: Awaited<ReturnType<typeof createTestDb>>;
let env: ReturnType<typeof makeEnv>;
let reader: TestUser;
let viewer: Viewer;
let seeded: Seeded[];
beforeAll(async () => {
  test = await createTestDb();
  env = makeEnv(test.db);
  reader = await makeUser(env, 'STUDENT');
  viewer = (await loadViewer(test.db, reader.id))!;
  seeded = [];
  for (let i = 0; i < TOTAL; i++) {
    // Repeated counts and times on purpose: ties must not drop or repeat a card.
    const f = { upvotes: (i * 7) % 11, severity: (['low', 'medium', 'high'] as const)[i % 3]!, createdAt: NOW - Math.floor(i / 2) * 5 * HOUR };
    seeded.push({ ...f, publicId: await insertIssueRow(test.db, { ...f, category: i % 2 ? 'PEST' : 'WASHROOM', placeId: i % 5 ? 'K18-A-03-W1' : 'K18-B-02-L1' }) });
  }
});
afterAll(() => test.dispose());

const page = async (query: string, user = reader) => {
  const res = await call(env, user.token, 'GET', `/api/feed?${query}`);
  expect(res.status, query).toBe(200);
  return (await res.json()) as FeedPage;
};
async function walk(query: string): Promise<FeedItem[][]> {
  const pages: FeedItem[][] = [];
  let cursor: string | null = '';
  while (cursor !== null) {
    const { items, nextCursor }: FeedPage = await page(`${query}${cursor && `&cursor=${cursor}`}`);
    pages.push(items);
    cursor = nextCursor;
  }
  return pages;
}
const sorted = (key: (s: Seeded) => number) =>
  [...seeded].sort((a, b) => key(b) - key(a) || b.createdAt - a.createdAt || (a.publicId < b.publicId ? 1 : -1)).map((s) => s.publicId);

describe('order and paging', () => {
  it.each([
    ['new', (s: Seeded) => s.createdAt],
    ['top', (s: Seeded) => s.upvotes],
    ['hot', (s: Seeded) => hotScore(s.upvotes, s.severity, s.createdAt, NOW)],
  ] as const)('%s: every card once, in order, in pages of 20', async (sort, key) => {
    const pages = await walk(`sort=${sort}`);
    expect(pages.map((p) => p.length)).toEqual([FEED_PAGE, FEED_PAGE, TOTAL - 2 * FEED_PAGE]);
    const ids = pages.flat().map((i) => i.publicId);
    expect(new Set(ids).size).toBe(TOTAL);
    // Hot decays from the request's own clock, a moment after NOW; the seeded scores differ by far more than that.
    expect(ids).toEqual(sorted(key));
  });

  it('scores in SQL exactly as the shared hotScore does', async () => {
    const { nextCursor, items } = await getFeed(loadConfig(env), viewer, { state: 'open', sort: 'hot' }, NOW);
    const last = seeded.find((s) => s.publicId === items.at(-1)!.publicId)!;
    expect(decodeCursor(nextCursor!, 'hot').key).toBeCloseTo(hotScore(last.upvotes, last.severity, last.createdAt, NOW), 10);
  });

  it('keeps the first page’s clock, and is not shifted by a new complaint', async () => {
    const config = loadConfig(env);
    const first = await getFeed(config, viewer, { state: 'open', sort: 'hot' }, NOW);
    const extra = await insertIssueRow(test.db, { upvotes: 40, severity: 'high' });
    const second = await getFeed(config, viewer, { state: 'open', sort: 'hot', cursor: first.nextCursor! }, NOW + 48 * HOUR);
    const expected = sorted((s) => hotScore(s.upvotes, s.severity, s.createdAt, NOW));
    expect([...first.items, ...second.items].map((i) => i.publicId)).toEqual(expected.slice(0, 2 * FEED_PAGE));
    expect((await page('')).items[0]!.publicId).toBe(extra);
    await test.db.prepare("UPDATE issues SET status = 'Archived' WHERE public_id = ?").bind(extra).run();
  });

  it('refuses a broken cursor or one from another order', async () => {
    const { nextCursor } = await page('sort=new');
    const forged = btoa(JSON.stringify(['new', 1, "1' OR 1=1", 1, 'x']));
    for (const bad of [`sort=top&cursor=${nextCursor}`, 'sort=new&cursor=abc', `sort=new&cursor=${forged}`, 'sort=best', 'floor=two', 'category=NOPE']) {
      expect((await call(env, reader.token, 'GET', `/api/feed?${bad}`)).status, bad).toBe(422);
    }
  });
});

describe('filters', () => {
  it('by category, place kind, block and floor', async () => {
    const count = async (q: string) => (await walk(`sort=new&${q}`)).flat().length;
    expect(await count('category=PEST')).toBe(TOTAL / 2);
    expect(await count('kind=LIFT')).toBe(TOTAL / 5);
    expect(await count('block=B&floor=2')).toBe(TOTAL / 5);
    expect(await count('block=B&floor=3')).toBe(0);
    expect(await count('hostel=K18&block=A&category=WASHROOM')).toBe(20);
  });

  it('by state: open, fixed, all; archived in none', async () => {
    const [fixed, gone] = [await insertIssueRow(test.db, { status: 'Resolved', resolvedAt: NOW }), await insertIssueRow(test.db, { status: 'Archived' })];
    const ids = async (state: string) => (await walk(`sort=new&state=${state}`)).flat().map((i) => i.publicId);
    expect(await ids('fixed')).toEqual([fixed]);
    expect(await ids('open')).not.toContain(fixed);
    expect(await ids('all')).toHaveLength(TOTAL + 1);
    for (const state of ['open', 'fixed', 'all']) expect(await ids(state)).not.toContain(gone);
  });
});

describe('a card', () => {
  it('knows my own anonymous complaint and my vote, and tells others nothing', async () => {
    const mine = await fileIssue(env, reader, { title: 'Mine, anonymous', isPseudonymous: true, spotNote: 'Left sink' });
    const other = await makeUser(env, 'STUDENT');
    const card = async (user: TestUser) => (await page('sort=new', user)).items.find((i) => i.publicId === mine)!;
    expect(await card(reader)).toMatchObject({ isMine: true, hasUpvoted: true, upvotes: 1 });
    expect(await card(other)).toMatchObject({ isMine: false, hasUpvoted: false, upvotes: 1 });
    expect((await upvote(env, other.token, mine)).status).toBe(200);
    expect(await card(other)).toMatchObject({ hasUpvoted: true, upvotes: 2 });
    expect(JSON.stringify(await card(other))).not.toContain(reader.name);
  });
});
