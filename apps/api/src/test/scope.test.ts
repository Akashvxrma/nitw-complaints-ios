// Hostel scope: every read route, signed out, across hostels, without a room, and right after a move.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { logger } from '../shared/logger';
import { fileIssue, insertIssueRow, makeUser, observe, upvote, vote, type TestUser } from './lifecycle-helpers';
import { flag, merge, setup6, type World6 } from './part6-helpers';
import { resolve } from './part5-helpers';
import { call, FILES, MEGA_WASHROOM, upload } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let w: World6;
let k18: TestUser;
let mega: TestUser;
let megaWarden: TestUser;
let inK18: string;
let inMega: string;
let photo: string;

beforeAll(async () => {
  w = await setup6();
  [k18, mega] = [await makeUser(w.env, 'STUDENT', { room: 'K18-A-05-R1' }), await makeUser(w.env, 'STUDENT', { room: 'MEGA-A-05-R1' })];
  megaWarden = await makeUser(w.env, 'WARDEN', { hostels: ['MEGA'] });
  photo = (await upload(w.env, k18.token, 'image/webp', FILES.webp)).storageKey;
  inK18 = await fileIssue(w.env, k18, { category: 'WATER_SUPPLY', title: 'K18 complaint', media: [{ storageKey: photo }] });
  inMega = await fileIssue(w.env, mega, { placeId: MEGA_WASHROOM, title: 'Mega complaint' });
});
afterAll(() => w.test.dispose());

const text = async (user: TestUser, path: string) => (await call(w.env, user.token, 'GET', path)).text();
const status = async (user: TestUser | null, path: string, method = 'GET', json?: unknown) => (await call(w.env, user?.token ?? null, method, path, { json })).status;

describe('signed out', () => {
  const OPEN = new Set(['/health', '/ready']);
  /** Every GET the app has, taken from the router so a new route cannot be forgotten. */
  const reads = [...new Set(app.routes.filter((r) => r.method === 'GET' && !r.path.includes('*')).map((r) => r.path))];

  it('reads nothing but health', async () => {
    expect(reads.length).toBeGreaterThan(14);
    for (const path of reads.filter((p) => !OPEN.has(p))) {
      const url = path.replace(':hostel', 'K18').replace(':publicId', inK18).replace(':key', photo).replace(':id', k18.id);
      expect(await status(null, url), path).toBe(401);
    }
    for (const path of OPEN) expect(await status(null, path)).toBe(200);
  });
});

describe('across hostels', () => {
  it('keeps the feed, my reports, triage and moderation to one hostel', async () => {
    for (const [user, own, other] of [[k18, 'K18 complaint', 'Mega complaint'], [mega, 'Mega complaint', 'K18 complaint'], [megaWarden, 'Mega complaint', 'K18 complaint']] as const) {
      const feed = await text(user, '/api/feed?sort=new&state=all');
      expect(feed).toContain(own);
      expect(feed).not.toContain(other);
    }
    expect(await text(k18, '/api/my-reports')).not.toContain('Mega complaint');
    expect(await text(megaWarden, '/api/triage')).not.toContain('K18 complaint');
    expect(await text(w.resolver, '/api/triage')).not.toContain('Mega complaint');
    const both = await text(w.admin, '/api/feed?sort=new');
    for (const title of ['K18 complaint', 'Mega complaint']) expect(both).toContain(title);
  });

  it('answers 403 for a hostel named in the path or query', async () => {
    for (const user of [mega, megaWarden]) {
      for (const path of ['/api/hostels/K18/live', '/api/hostels/K18/metrics', '/api/feed?hostel=K18']) expect(await status(user, path), path).toBe(403);
    }
    expect(await status(megaWarden, '/api/hostels/K18/export.csv')).toBe(403);
    expect(await status(megaWarden, '/api/triage?hostel=K18')).toBe(403);
    expect(await status(megaWarden, '/api/residents?q=Test&hostel=K18')).toBe(403);
  });

  it('answers 404 for a complaint, exactly as for one that never existed', async () => {
    const missing = await call(w.env, mega.token, 'GET', '/api/issues/NITW-K18-ZZZZZZ');
    const hidden = await call(w.env, mega.token, 'GET', `/api/issues/${inK18}`);
    expect([missing.status, hidden.status]).toEqual([404, 404]);
    const body = async (res: Response) => ((await res.json()) as { error: { code: string; message: string } }).error;
    const [a, b] = [await body(missing), await body(hidden)];
    expect([a.code, a.message]).toEqual([b.code, b.message]);
    expect(await status(k18, `/api/issues/${inMega}`)).toBe(404);
    expect(await status(megaWarden, `/api/issues/${inK18}`)).toBe(404);
    expect(await status(mega, `/api/evidence/${photo}`)).toBe(404);
  });

  it('answers 404 for every write on such a complaint', async () => {
    expect((await upvote(w.env, mega.token, inK18)).status).toBe(404);
    expect((await upvote(w.env, mega.token, inK18, 'DELETE')).status).toBe(404);
    expect((await observe(w.env, mega.token, inK18)).status).toBe(404);
    expect((await vote(w.env, mega.token, inK18, { verdict: 'VERIFIED' })).status).toBe(404);
    expect((await flag(w, mega, inK18)).status).toBe(404);
    expect(await status(mega, `/api/issues/${inK18}/escalate`, 'POST', { tier: 1 })).toBe(404);
    expect(await status(megaWarden, `/api/issues/${inK18}/status`, 'PATCH', { to: 'Acknowledged' })).toBe(404);
    expect(await status(megaWarden, `/api/triage/${inK18}/ticket`, 'PATCH', { externalTicketRef: 'X-1' })).toBe(404);
    expect(await status(megaWarden, `/api/triage/${inK18}/reassign`, 'PATCH', { category: 'PEST', note: 'Not water at all' })).toBe(404);
    expect((await merge(w, megaWarden.token, inK18, inMega)).status).toBe(404);
  });
});

describe('someone without a room or a hostel', () => {
  it('is told to register (students) or to ask for a hostel (staff)', async () => {
    const roomless = await makeUser(w.env, 'STUDENT', { room: null });
    for (const path of ['/api/feed', '/api/hostels/K18/live', '/api/hostels/K18/metrics', '/api/issues/duplicates?placeId=K18-A-03-W1&category=PEST']) {
      const res = await call(w.env, roomless.token, 'GET', path);
      expect([res.status, await res.text()], path).toEqual([403, expect.stringContaining('ROOM_REQUIRED')]);
    }
    expect(await status(roomless, `/api/issues/${inK18}`)).not.toBe(200);
    expect(await status(roomless, `/api/evidence/${photo}`)).not.toBe(200);
    for (const role of ['STAFF', 'RESOLVER', 'WARDEN'] as const) {
      const user = await makeUser(w.env, role);
      expect(await status(user, '/api/feed'), role).toBe(403);
      expect(await status(user, `/api/issues/${inK18}`), role).not.toBe(200);
    }
  });
});

describe('after a move', () => {
  it('loses the old hostel at once, with the same token, everywhere', async () => {
    const mover = await makeUser(w.env, 'STUDENT', { room: 'K18-A-05-R9' });
    const own = await fileIssue(w.env, mover, { category: 'WATER_SUPPLY', title: 'Left behind' });
    await resolve(w, own); // leaves them a VERIFY_FIX notice
    const link = (JSON.parse(await text(mover, `/api/issues/${inK18}`)) as { evidence: { url: string }[] }).evidence[0]!.url;
    expect(await status(null, link)).toBe(200);
    expect(await text(mover, '/api/notifications')).toContain('Left behind');

    const moved = await call(w.env, w.admin.token, 'PATCH', `/api/residents/${mover.id}/room`, { json: { placeId: 'MEGA-A-05-R9', note: 'Changed hostels' } });
    expect(moved.status).toBe(200);

    for (const id of [own, inK18]) expect(await status(mover, `/api/issues/${id}`)).toBe(404);
    expect(await status(null, link)).toBe(404);
    expect(await status(mover, '/api/hostels/K18/live')).toBe(403);
    expect((await upvote(w.env, mover.token, inK18)).status).toBe(404);
    for (const path of ['/api/feed?sort=new&state=all', '/api/my-reports', '/api/notifications']) {
      const seen = await text(mover, path);
      for (const old of ['Left behind', 'K18 complaint', own]) expect(seen, path).not.toContain(old);
    }
    expect(JSON.parse(await text(mover, '/api/notifications'))).toMatchObject({ unread: 0 });
    expect(await text(mover, '/api/feed?sort=new')).toContain('Mega complaint');
  });

  it('gives staff nothing once their hostel is taken away', async () => {
    const warden = await makeUser(w.env, 'WARDEN', { hostels: ['K18'] });
    expect(await status(warden, `/api/issues/${inK18}`)).toBe(200);
    await w.test.db.prepare("UPDATE users SET assigned_hostels = '[\"MEGA\"]' WHERE id = ?").bind(warden.id).run();
    expect(await status(warden, `/api/issues/${inK18}`)).toBe(404);
    expect(await status(warden, '/api/feed?hostel=K18')).toBe(403);
  });
});

it('shows a rejected complaint to nobody but whoever runs the hostel', async () => {
  const id = await insertIssueRow(w.test.db, { title: 'Rejected one' });
  await w.test.db.prepare("UPDATE issues SET moderation_state = 'rejected', status = 'Archived' WHERE public_id = ?").bind(id).run();
  for (const user of [k18, w.resolver, megaWarden]) expect(await status(user, `/api/issues/${id}`)).toBe(404);
  expect(await status(w.admin, `/api/issues/${id}`)).toBe(200);
});
