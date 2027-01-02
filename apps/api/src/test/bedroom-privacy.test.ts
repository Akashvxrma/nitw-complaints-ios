// A room number names its two residents. Only the reporter, whoever lives there now, and staff in scope may see it.
import type { FeedPage, IssueDetail } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as senders from '../features/notifications/sender';
import { maskRoom, MASKED_ROOM } from '../shared/place-view';
import { logger } from '../shared/logger';
import { fileIssue, makeUser, observe, patchStatus, vote, type TestUser } from './lifecycle-helpers';
import { resolve } from './part5-helpers';
import { flag, merge, setup6, type World6 } from './part6-helpers';
import { call, FILES, upload } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

const ROOM = 'K18-A-06-R17';
/** Every way the door could be written, plus its place id. */
const LEAK = /A\s?-?6\s?-?17|\bA617\b|K18-A-06-R17|-R17\b/i;

let w: World6;
let owner: TestUser;
let mate: TestUser;
let neighbour: TestUser;
let warden: TestUser;
let electrician: TestUser;
let plumber: TestUser;
let publicId: string;

beforeAll(async () => {
  w = await setup6();
  [owner, mate, neighbour] = [await makeUser(w.env, 'STUDENT', { room: ROOM }), await makeUser(w.env, 'STUDENT', { room: ROOM }), await makeUser(w.env, 'STUDENT', { room: 'K18-A-06-R18' })];
  warden = await makeUser(w.env, 'WARDEN', { hostels: ['K18'] });
  electrician = await makeUser(w.env, 'RESOLVER', { hostels: ['K18'], categories: ['ELECTRICAL'] });
  plumber = await makeUser(w.env, 'RESOLVER', { hostels: ['K18'], categories: ['WASHROOM'] });
  const { storageKey } = await upload(w.env, owner.token, 'image/webp', FILES.webp);
  publicId = await fileIssue(w.env, owner, {
    placeId: ROOM, category: 'ELECTRICAL', title: 'Fan dead in A6-17', description: 'Room no 17, that is a6 17, since Monday', spotNote: 'Above the bed in A617', media: [{ storageKey }],
  });
});
afterAll(() => w.test.dispose());

const text = async (user: TestUser, path: string) => {
  const res = await call(w.env, user.token, 'GET', path);
  expect(res.status, path).toBe(200);
  return res.text();
};
const detailFor = async (user: TestUser) => JSON.parse(await text(user, `/api/issues/${publicId}`)) as IssueDetail;

describe('who sees the door', () => {
  it('the reporter, their roommate, the warden, the electrician and an admin do', async () => {
    for (const user of [owner, mate, warden, electrician, w.admin]) {
      const { place } = await detailFor(user);
      expect(place).toEqual({ hostelCode: 'K18', block: 'A', floor: 6, kind: 'ROOM', label: 'Room A6-17, Zone A, Floor 6', placeId: ROOM, exact: true });
    }
  });

  it('a neighbour and a resolver of another trade get block and floor', async () => {
    for (const user of [neighbour, plumber]) {
      expect((await detailFor(user)).place).toEqual({ hostelCode: 'K18', block: 'A', floor: 6, kind: 'ROOM', label: 'Zone A, Floor 6', placeId: null, exact: false });
      expect(await text(user, `/api/issues/${publicId}`)).not.toMatch(LEAK);
    }
  });
});

describe('no surface leaks it to a neighbour', () => {
  it.each([
    ['feed', '/api/feed?sort=new&kind=ROOM'],
    ['hot feed of the floor', '/api/feed?block=A&floor=6'],
    ['live', '/api/hostels/K18/live'],
    ['metrics', '/api/hostels/K18/metrics'],
    ['duplicates next door', '/api/issues/duplicates?placeId=K18-A-06-W1&category=ELECTRICAL'],
    ['my reports', '/api/my-reports'],
    ['notifications', '/api/notifications'],
  ])('%s', async (_name, path) => {
    expect(await text(neighbour, path)).not.toMatch(LEAK);
  });

  it('live counts it on its floor and never lists it as a place', async () => {
    const live = JSON.parse(await text(neighbour, '/api/hostels/K18/live')) as { floors: { block: string; floor: number; open: number }[]; places: unknown[] };
    expect(live.floors).toContainEqual({ block: 'A', floor: 6, open: 1, overdue: 0 });
    expect(live.places).toEqual([]);
  });

  it('the feed gives the reporter the door and the neighbour the floor, from the same row', async () => {
    const item = async (user: TestUser) => (JSON.parse(await text(user, '/api/feed?sort=new')) as FeedPage).items.find((i) => i.publicId === publicId)!;
    expect((await item(owner)).place).toMatchObject({ exact: true, placeId: ROOM });
    expect((await item(neighbour)).place).toMatchObject({ exact: false, placeId: null });
    expect((await item(neighbour)).title).toBe(`Fan dead in ${MASKED_ROOM}`);
  });

  it('CSV names a kind and a floor, even to staff', async () => {
    for (const user of [warden, plumber]) {
      const csv = await text(user, '/api/hostels/K18/export.csv');
      expect(csv).not.toMatch(LEAK);
    }
    expect(await text(warden, '/api/hostels/K18/export.csv')).toContain(',K18,A,6,ROOM,');
  });

  it('triage shows the door to the desk that has to go there', async () => {
    expect(await text(electrician, '/api/triage')).toContain('A6-17');
    expect(await text(plumber, '/api/triage')).not.toMatch(LEAK);
  });

  it('text added later is masked: notes, details, disputes and flags', async () => {
    expect((await observe(w.env, mate.token, publicId, { note: 'I sleep in A6-17 too' })).status).toBe(201);
    expect((await patchStatus(w.env, electrician.token, publicId, { to: 'Acknowledged', note: 'Coming to A6-17 at five' })).status).toBe(200);
    expect((await call(w.env, electrician.token, 'PATCH', `/api/triage/${publicId}/ticket`, { json: { externalTicketRef: 'A6-17', waitingParts: { eta: Date.now() + 86_400_000, note: 'Capacitor for room 617' } } })).status).toBe(200);
    expect((await flag(w, neighbour, publicId, 'SPAM', 'The guy in A6-17 again')).status).toBe(201);
    expect(await text(neighbour, `/api/issues/${publicId}`)).not.toMatch(LEAK);
    expect(await text(neighbour, `/api/issues/${publicId}`)).not.toMatch(/\b617\b/); // on its own: a timestamp may end in 617
    expect(await text(warden, '/api/admin/moderation')).not.toMatch(LEAK);
  });

  it('notifications and office emails carry no door, not even to those who may see it', async () => {
    const send = vi.fn(async () => {});
    const spy = vi.spyOn(senders, 'notificationSender').mockReturnValue({ channel: 'EMAIL', send } as unknown as ReturnType<typeof senders.notificationSender>);
    await w.test.db.prepare("UPDATE escalation_contacts SET email = 'office@example.test', verified_at = 1").run();
    await resolve(w, publicId);
    for (const user of [owner, mate]) expect((await vote(w.env, user.token, publicId, { verdict: 'STILL_BROKEN', note: 'Still dead in A6-17' })).status).toBeLessThan(300);
    spy.mockRestore();
    expect(send).toHaveBeenCalled();
    expect(JSON.stringify(send.mock.calls)).not.toMatch(LEAK);
    const { results } = await w.test.db.prepare('SELECT title, body FROM notifications').all();
    expect(results.length).toBeGreaterThan(3);
    expect(JSON.stringify(results)).not.toMatch(LEAK);
    expect(await text(neighbour, `/api/issues/${publicId}`)).not.toMatch(LEAK);
  });
});

describe('anonymity and time', () => {
  it('refuses anonymity on a bedroom, for the complaint and for a detail on it', async () => {
    const json = { placeId: 'K18-A-06-R18', category: 'WIFI_NETWORK', isPseudonymous: true };
    await expect(fileIssue(w.env, neighbour, json)).rejects.toThrow(/422/);
    const other = await makeUser(w.env, 'STUDENT', { room: 'K18-A-06-R18' });
    const theirs = await fileIssue(w.env, neighbour, { ...json, isPseudonymous: false });
    expect((await observe(w.env, other.token, theirs, { note: 'Same', isPseudonymous: true })).status).toBe(422);
    await expect(w.test.db.prepare('UPDATE issues SET is_pseudonymous = 1, creator_user_id = NULL WHERE public_id = ?').bind(theirs).run()).rejects.toThrow(/CHECK/);
  });

  it('follows the people: who moves in sees it, who moves out does not', async () => {
    const move = (id: string, placeId: string) => call(w.env, w.admin.token, 'PATCH', `/api/residents/${id}/room`, { json: { placeId, note: 'Room swap agreed' } });
    expect((await move(mate.id, 'K18-A-06-R20')).status).toBe(200);
    expect((await detailFor(mate)).place.exact).toBe(false);
    expect((await move(neighbour.id, ROOM)).status).toBe(200);
    expect((await detailFor(neighbour)).place.exact).toBe(true);
  });

  it('a merge of a bedroom into a shared place tells nobody which room', async () => {
    const a = await makeUser(w.env, 'STUDENT', { room: 'K18-B-06-R17' });
    const reader = await makeUser(w.env, 'STUDENT', { room: 'K18-B-06-R30' });
    const source = await fileIssue(w.env, a, { placeId: 'K18-B-06-R17', category: 'WIFI_NETWORK', title: 'No wifi in B6-17', description: 'B6-17 has none' });
    const target = await fileIssue(w.env, reader, { category: 'WIFI_NETWORK', placeId: 'K18-B-06-W1' });
    expect((await merge(w, warden.token, source, target)).status).toBe(200);
    for (const id of [source, target]) expect(await text(reader, `/api/issues/${id}`)).not.toMatch(/B6.?17|R17/);
  });
});

describe('maskRoom', () => {
  const k18 = { hostelCode: 'K18', kind: 'ROOM', label: 'A6-17' } as const;
  const mega = { hostelCode: 'MEGA', kind: 'ROOM', label: '3306' } as const;

  it.each([
    [k18, 'Leak in A6-17', 'Leak in [room]'],
    [k18, 'next to a6 18 and B917', 'next to [room] and [room]'],
    [k18, 'Room no. 17 is dark', '[room] is dark'],
    [mega, '3306 has no light', '[room] has no light'],
    [k18, 'In A 617, A/6/17, A 6 17 or just 617 and 6-17', 'In [room], [room], [room] or just [room] and [room]'],
    [k18, 'A 200 litre tank, 1617 rupees, 6 17', 'A 200 litre tank, 1617 rupees, 6 17'],
    [k18, 'Call me at 5 pm, 2 fans, 60 W', 'Call me at 5 pm, 2 fans, 60 W'],
    [mega, 'Two of 4 tube lights', 'Two of 4 tube lights'],
  ])('%o: %s', (place, input, output) => {
    expect(maskRoom(input, place)).toBe(output);
  });

  it('leaves shared places alone, and catches a corrected label', () => {
    expect(maskRoom('Outside A6-17', { hostelCode: 'K18', kind: 'WASHROOM', label: 'Washroom 1' })).toBe('Outside A6-17');
    expect(maskRoom('Warden flat, Corner Suite', { hostelCode: 'K18', kind: 'ROOM', label: 'Corner Suite' })).toBe('Warden flat, [room]');
  });
});
