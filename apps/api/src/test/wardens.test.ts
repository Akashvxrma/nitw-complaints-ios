// WARDEN: runs whole hostels, and nothing outside them.
import type { AdminUser, FeedPage, ResidentRow, TriageList } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../shared/logger';
import { insertIssueRow, makeUser, patchStatus, row, type TestUser } from './lifecycle-helpers';
import { water } from './part5-helpers';
import { flag, merge, moderate, setup6, type World6 } from './part6-helpers';
import { call, MEGA_WASHROOM } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let w: World6;
let k18: TestUser;
let mega: TestUser;
beforeAll(async () => {
  w = await setup6();
  [k18, mega] = [await makeUser(w.env, 'WARDEN', { hostels: ['K18'] }), await makeUser(w.env, 'WARDEN', { hostels: ['MEGA'] })];
});
afterAll(() => w.test.dispose());

const move = (by: TestUser, id: string, placeId: string | null) => call(w.env, by.token, 'PATCH', `/api/residents/${id}/room`, { json: { placeId, note: 'Room swap agreed' } });
const search = async (by: TestUser, q: string, hostel = '') =>
  ((await (await call(w.env, by.token, 'GET', `/api/residents?q=${encodeURIComponent(q)}${hostel && `&hostel=${hostel}`}`)).json()) as { residents: ResidentRow[] }).residents;
const override = (by: TestUser, placeId: string) => call(w.env, by.token, 'PATCH', `/api/admin/places/${placeId}`, { json: { label: 'Corner', beds: null, active: true } });

describe('moving residents', () => {
  it('needs both rooms in their hostels', async () => {
    const student = await makeUser(w.env, 'STUDENT', { room: 'K18-B-01-R1' });
    const res = await move(k18, student.id, 'K18-B-01-R2');
    expect(res.status).toBe(200);
    expect(((await res.json()) as ResidentRow).residence).toMatchObject({ placeId: 'K18-B-01-R2', selfChangesLeft: 1 });
    expect((await move(k18, student.id, 'MEGA-A-01-R1')).status).toBe(403); // out of theirs
    expect((await move(mega, student.id, 'MEGA-A-01-R1')).status).toBe(403); // from someone else's
    expect((await move(mega, student.id, null)).status).toBe(403);
    expect((await move(w.admin, student.id, 'MEGA-A-01-R1')).status).toBe(200);
    expect((await move(k18, student.id, null)).status).toBe(403);
    expect((await move(mega, student.id, null)).status).toBe(200);
    const audit = await w.test.db.prepare('SELECT source, actor_user_id, note FROM room_assignments WHERE user_id = ? ORDER BY rowid').bind(student.id).all();
    expect(audit.results.slice(1).map((r) => [r.source, r.actor_user_id])).toEqual([['STAFF_MOVE', k18.id], ['STAFF_MOVE', w.admin.id], ['STAFF_MOVE', mega.id]]);
  });

  it('places someone with no room, but not into a full one, and never themselves', async () => {
    const student = await makeUser(w.env, 'STUDENT', { room: null });
    for (let i = 0; i < 2; i++) await makeUser(w.env, 'STUDENT', { room: 'K18-B-01-R5' });
    const full = await move(k18, student.id, 'K18-B-01-R5');
    expect([full.status, await full.text()]).toEqual([409, expect.stringContaining('ROOM_FULL')]);
    expect((await move(k18, student.id, null)).status).toBe(409);
    expect((await move(k18, student.id, 'K18-B-01-R6')).status).toBe(200);
    expect((await move(k18, k18.id, 'K18-B-01-R7')).status).toBe(403);
    expect((await move(k18, crypto.randomUUID(), 'K18-B-01-R7')).status).toBe(404);
  });

  it('is not for resolvers or residents', async () => {
    const student = await w.student();
    for (const user of [student, w.resolver]) {
      expect((await move(user, student.id, 'K18-B-01-R8')).status).toBe(403);
      expect((await call(w.env, user.token, 'GET', '/api/residents?q=Test')).status).toBe(403);
    }
  });
});

describe('resident search', () => {
  it('finds by name and by door, only in their hostels', async () => {
    const mine = await makeUser(w.env, 'STUDENT', { room: 'K18-B-01-R9' });
    const theirs = await makeUser(w.env, 'STUDENT', { room: 'MEGA-B-01-R9' });
    expect((await search(k18, mine.name)).map((r) => r.userId)).toEqual([mine.id]);
    expect((await search(k18, 'B1-09')).map((r) => r.userId)).toEqual([mine.id]);
    expect(await search(k18, theirs.name)).toEqual([]);
    expect((await search(mega, theirs.name)).map((r) => r.userId)).toEqual([theirs.id]);
    expect((await search(w.admin, theirs.name))).toHaveLength(1);
    expect((await call(w.env, k18.token, 'GET', '/api/residents?q=Test&hostel=MEGA')).status).toBe(403);
  });

  it('does not name the room someone had in the other hostel', async () => {
    const student = await makeUser(w.env, 'STUDENT', { room: 'MEGA-B-02-R7' });
    await move(w.admin, student.id, 'K18-B-02-R7');
    const seen = JSON.stringify(await search(k18, student.name));
    expect(seen).toContain('B2-07');
    expect(seen).not.toContain('2207');
    expect(JSON.stringify(await search(w.admin, student.name))).toContain('2207');
  });
});

describe('complaints', () => {
  it('sees and works every category of their hostel, and none of the other', async () => {
    const { publicId } = await water(w);
    const wifi = await water(w, { category: 'WIFI_NETWORK', title: 'No signal' });
    const elsewhere = await insertIssueRow(w.test.db, { placeId: MEGA_WASHROOM });
    const list = (await (await call(w.env, k18.token, 'GET', '/api/triage')).json()) as TriageList;
    const ids = list.items.map((i) => i.publicId);
    expect(ids).toEqual(expect.arrayContaining([publicId, wifi.publicId]));
    expect(ids).not.toContain(elsewhere);
    expect((await patchStatus(w.env, k18.token, publicId, { to: 'Acknowledged' })).status).toBe(200);
    expect((await patchStatus(w.env, mega.token, wifi.publicId, { to: 'Acknowledged' })).status).toBe(404);
    expect((await patchStatus(w.env, k18.token, elsewhere, { to: 'Acknowledged' })).status).toBe(404);
  });

  it('moderates and merges inside their hostel only', async () => {
    const [a, b] = [await water(w), await water(w)];
    expect((await flag(w, await w.student(), a.publicId)).status).toBe(201);
    const queue = async (by: TestUser) => (await call(w.env, by.token, 'GET', '/api/admin/moderation')).text();
    expect(await queue(k18)).toContain(a.publicId);
    expect(await queue(mega)).not.toContain(a.publicId);
    expect((await moderate(w, mega.token, a.publicId, { action: 'reject', reasonCode: 'DUPLICATE' })).status).toBe(404);
    expect((await merge(w, mega.token, a.publicId, b.publicId)).status).toBe(404);
    expect((await merge(w, k18.token, a.publicId, b.publicId)).status).toBe(200);
  });

  it('corrects places of their hostel only', async () => {
    expect((await override(k18, 'K18-B-01-W1')).status).toBe(200);
    expect((await override(k18, MEGA_WASHROOM)).status).toBe(403);
    expect((await override(mega, 'K18-B-01-W1')).status).toBe(403);
    expect((await override(w.resolver, 'K18-B-01-W1')).status).toBe(403);
    expect((await override(k18, 'K18-B-01-W99')).status).toBe(404);
    await insertIssueRow(w.test.db, { placeId: 'K18-B-01-W1', title: 'Relabelled' });
    const feed = (await (await call(w.env, k18.token, 'GET', '/api/feed?block=B&floor=1')).json()) as FeedPage;
    expect(feed.items.find((i) => i.title === 'Relabelled')!.place.label).toContain('Corner');
  });

  it('cannot give out roles', async () => {
    const student = await w.student();
    expect((await call(w.env, k18.token, 'PATCH', `/api/admin/users/${student.id}/role`, { json: { role: 'WARDEN', assignedHostels: ['K18'] } })).status).toBe(403);
    expect((await call(w.env, k18.token, 'GET', '/api/admin/users?q=Test')).status).toBe(403);
    const granted = await call(w.env, w.admin.token, 'PATCH', `/api/admin/users/${student.id}/role`, { json: { role: 'WARDEN', assignedHostels: ['K18'], note: 'New warden' } });
    expect(granted.status).toBe(200);
    expect(((await granted.json()) as { user: AdminUser }).user).toMatchObject({ role: 'WARDEN', assignedHostels: ['K18'] });
    expect(await row(w.test.db, 'SELECT to_role FROM role_grants WHERE user_id = ?', student.id)).toEqual({ to_role: 'WARDEN' });
  });
});
