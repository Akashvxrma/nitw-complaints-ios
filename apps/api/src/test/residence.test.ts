// The room rule: register once, change it yourself once, never more people than beds, and a record nobody can rewrite.
import type { PlaceOption, Residence } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { applyMove } from '../features/residence/repository';
import { logger } from '../shared/logger';
import { createTestDb } from './d1';
import { giveRoom, makeEnv, makeUser, row, type TestUser } from './lifecycle-helpers';
import { all } from './part5-helpers';
import { call, WASHROOM } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let test: Awaited<ReturnType<typeof createTestDb>>;
let env: ReturnType<typeof makeEnv>;
let admin: TestUser;
beforeAll(async () => {
  test = await createTestDb();
  env = makeEnv(test.db);
  admin = await makeUser(env, 'ADMIN');
});
afterAll(() => test.dispose());

const newcomer = () => makeUser(env, 'STUDENT', { room: null });
const register = (user: TestUser, placeId: string) => call(env, user.token, 'POST', '/api/residence', { json: { placeId } });
const change = (user: TestUser, placeId: string, reason = 'Closer to my batch') => call(env, user.token, 'POST', '/api/residence/change', { json: { placeId, reason } });
const move = (user: TestUser, placeId: string | null) => call(env, admin.token, 'PATCH', `/api/residents/${user.id}/room`, { json: { placeId, note: 'Warden office request' } });
const override = (placeId: string, json: Record<string, unknown>) => call(env, admin.token, 'PATCH', `/api/admin/places/${placeId}`, { json: { label: null, beds: null, active: true, ...json } });
const code = async (res: Response) => `${res.status} ${((await res.json()) as { error: { code: string } }).error.code}`;
const occupants = async (placeId: string) => (await row<{ n: number }>(test.db, 'SELECT count(*) AS n FROM residences WHERE place_id = ?', placeId))!.n;
const history = (user: TestUser) => all<{ source: string; from_place_id: string | null; to_place_id: string | null; note: string | null }>(test.db, 'SELECT source, from_place_id, to_place_id, note FROM room_assignments WHERE user_id = ? ORDER BY rowid', user.id);
const home = async (user: TestUser) => (await row<{ place_id: string }>(test.db, 'SELECT place_id FROM residences WHERE user_id = ?', user.id))?.place_id ?? null;

describe('register', () => {
  it('gives the room once, with one own change left, and shows it on the session', async () => {
    const user = await newcomer();
    const res = await register(user, 'K18-A-01-R1');
    expect(res.status).toBe(201);
    const { residence } = (await res.json()) as { residence: Residence };
    expect(residence).toMatchObject({ placeId: 'K18-A-01-R1', hostelCode: 'K18', block: 'A', floor: 1, roomLabel: 'A1-01', selfChangesLeft: 1 });
    expect(((await (await call(env, user.token, 'GET', '/api/auth/me')).json()) as { user: { residence: Residence } }).user.residence).toEqual(residence);
    expect(await code(await register(user, 'K18-A-01-R2'))).toBe('409 CONFLICT');
    expect(await history(user)).toEqual([{ source: 'REGISTER', from_place_id: null, to_place_id: 'K18-A-01-R1', note: null }]);
  });

  it('is only for students, and only for a bedroom that exists', async () => {
    for (const role of ['STAFF', 'RESOLVER', 'WARDEN', 'ADMIN'] as const) expect((await register(await makeUser(env, role), 'K18-A-01-R9')).status, role).toBe(403);
    const user = await newcomer();
    for (const bad of [WASHROOM, 'K18-A-01-R99', 'nonsense']) expect((await register(user, bad)).status, bad).toBe(422);
    expect((await call(env, null, 'POST', '/api/residence', { json: { placeId: 'K18-A-01-R9' } })).status).toBe(401);
  });

  it('refuses a full room and a closed one', async () => {
    const [a, b, c] = [await newcomer(), await newcomer(), await newcomer()];
    for (const user of [a, b]) expect((await register(user, 'K18-A-01-R3')).status).toBe(201);
    expect(await code(await register(c, 'K18-A-01-R3'))).toBe('409 ROOM_FULL');
    expect((await override('K18-A-01-R4', { active: false })).status).toBe(200);
    expect(await code(await register(c, 'K18-A-01-R4'))).toBe('409 CONFLICT');
    expect(await history(c)).toEqual([]);
  });

  it('follows a corrected bed count', async () => {
    expect((await override('K18-A-01-R5', { beds: 1 })).status).toBe(200);
    expect((await register(await newcomer(), 'K18-A-01-R5')).status).toBe(201);
    expect(await code(await register(await newcomer(), 'K18-A-01-R5'))).toBe('409 ROOM_FULL');
    expect((await override('K18-A-01-R5', { beds: 3 })).status).toBe(200);
    expect((await register(await newcomer(), 'K18-A-01-R5')).status).toBe(201);
  });
});

describe('races', () => {
  it('gives the last bed to exactly one of many', async () => {
    const room = 'K18-A-01-R10';
    expect((await register(await newcomer(), room)).status).toBe(201);
    const rivals = await Promise.all(Array.from({ length: 6 }, newcomer));
    const statuses = (await Promise.all(rivals.map((u) => register(u, room)))).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409, 409, 409, 409, 409]);
    expect(await occupants(room)).toBe(2);
    // Losers left no trace, so they can still register elsewhere.
    expect((await row<{ n: number }>(test.db, 'SELECT count(*) AS n FROM room_assignments WHERE to_place_id = ?', room))!.n).toBe(2);
  });

  it('holds at the write itself, when every rival has already passed the check', async () => {
    const room = 'K18-A-01-R11';
    const rivals = await Promise.all(Array.from({ length: 5 }, newcomer));
    const write = (u: TestUser) => applyMove(test.db, { userId: u.id, from: null, to: room, source: 'REGISTER', note: null, actorId: u.id, now: Date.now() });
    expect((await Promise.all(rivals.map(write))).filter(Boolean)).toHaveLength(2);
    expect(await occupants(room)).toBe(2);
  });

  it('lets one of two registrations by the same person through', async () => {
    const user = await newcomer();
    const statuses = (await Promise.all([register(user, 'K18-A-01-R12'), register(user, 'K18-A-01-R13')])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);
    expect(await history(user)).toHaveLength(1);
    const write = (to: string) => applyMove(test.db, { userId: user.id, from: null, to, source: 'REGISTER', note: null, actorId: user.id, now: Date.now() });
    expect(await write('K18-A-01-R14')).toBe(false);
  });

  it('lets one of two self-changes at once through, by the API and at the write', async () => {
    const user = await newcomer();
    await register(user, 'K18-A-01-R15');
    const answers = await Promise.all([change(user, 'K18-A-01-R16'), change(user, 'K18-A-01-R17')]);
    expect(answers.map((r) => r.status).filter((s) => s === 200)).toHaveLength(1);
    expect((await history(user)).map((h) => h.source)).toEqual(['REGISTER', 'SELF_CHANGE']);
    expect(await home(user)).toBe((await history(user))[1]!.to_place_id);

    const other = await newcomer();
    await register(other, 'K18-A-01-R18');
    const write = (to: string) => applyMove(test.db, { userId: other.id, from: 'K18-A-01-R18', to, source: 'SELF_CHANGE', note: 'x', actorId: other.id, now: Date.now() });
    expect((await Promise.all([write('K18-A-01-R19'), write('K18-A-01-R20')])).filter(Boolean)).toHaveLength(1);
    expect(await history(other)).toHaveLength(2);
  });

  it('is backed by the database, not only by the guard', async () => {
    const user = await makeUser(env, 'STUDENT', { room: 'K18-A-01-R21' });
    await expect(giveRoom(test.db, user.id, 'K18-A-01-R22')).rejects.toThrow(/append-only|UNIQUE constraint failed/);
    expect(await history(user)).toHaveLength(1);
  });
});

describe('change once', () => {
  it('moves once with a reason, then answers ROOM_CHANGE_USED for good', async () => {
    const user = await newcomer();
    expect(await code(await change(user, 'K18-A-02-R1'))).toBe('403 ROOM_REQUIRED');
    await register(user, 'K18-A-02-R1');
    expect((await change(user, 'K18-A-02-R2', 'no')).status).toBe(422);
    expect(await code(await change(user, 'K18-A-02-R1'))).toBe('409 CONFLICT');
    const res = await change(user, 'K18-A-02-R2');
    expect(res.status).toBe(200);
    expect((await res.json()) as object).toMatchObject({ residence: { placeId: 'K18-A-02-R2', selfChangesLeft: 0 } });
    expect(await code(await change(user, 'K18-A-02-R3'))).toBe('403 ROOM_CHANGE_USED');
    expect(await occupants('K18-A-02-R1')).toBe(0);
    // Staff can still move them, and that hands no change back.
    expect((await move(user, 'K18-A-02-R4')).status).toBe(200);
    expect(await code(await change(user, 'K18-A-02-R5'))).toBe('403 ROOM_CHANGE_USED');
    expect((await history(user)).map((h) => h.source)).toEqual(['REGISTER', 'SELF_CHANGE', 'STAFF_MOVE']);
  });

  it('does not use up the change on a full room', async () => {
    const user = await newcomer();
    await register(user, 'K18-A-02-R10');
    for (const u of [await newcomer(), await newcomer()]) await register(u, 'K18-A-02-R11');
    expect(await code(await change(user, 'K18-A-02-R11'))).toBe('409 ROOM_FULL');
    expect((await change(user, 'K18-A-02-R12')).status).toBe(200);
  });

  it('does not let someone who was moved out register again', async () => {
    const user = await newcomer();
    await register(user, 'K18-A-02-R13');
    expect((await move(user, null)).status).toBe(200);
    expect(await home(user)).toBeNull();
    expect(await (await call(env, user.token, 'GET', '/api/auth/me')).json()).toMatchObject({ user: { residence: null, movedOut: true } });
    expect(await code(await register(user, 'K18-A-02-R14'))).toBe('403 ROOM_CHANGE_USED');
    expect(await code(await change(user, 'K18-A-02-R14'))).toBe('403 ROOM_REQUIRED');
    expect((await move(user, 'K18-A-02-R14')).status).toBe(200);
  });
});

describe('GET /api/hostels/:hostel/rooms', () => {
  const rooms = async (user: TestUser, query = '') => ((await (await call(env, user.token, 'GET', `/api/hostels/K18/rooms${query}`)).json()) as { rooms: PlaceOption[] }).rooms;

  it('lists bedrooms with free beds to someone without a room, and names nobody', async () => {
    const user = await newcomer();
    const list = await rooms(user, '?block=A&floor=1');
    expect(list.every((r) => r.kind === 'ROOM' && r.block === 'A' && r.floor === 1)).toBe(true);
    expect(list.find((r) => r.id === 'K18-A-01-R3')).toEqual({ id: 'K18-A-01-R3', block: 'A', floor: 1, kind: 'ROOM', label: 'A1-03', beds: 2, taken: 2 });
    expect((await rooms(user, '?block=A&floor=1&all=true')).some((r) => r.kind === 'WASHROOM')).toBe(true);
    expect((await call(env, null, 'GET', '/api/hostels/K18/rooms')).status).toBe(401);
  });

  it('shows a closed room only to who can reopen it', async () => {
    const closed = (list: PlaceOption[]) => list.find((r) => r.id === 'K18-A-01-R4');
    const [k18, mega] = [await makeUser(env, 'WARDEN', { hostels: ['K18'] }), await makeUser(env, 'WARDEN', { hostels: ['MEGA'] })];
    expect(closed(await rooms(await newcomer(), '?block=A&floor=1'))).toBeUndefined();
    expect(closed(await rooms(mega, '?block=A&floor=1'))).toBeUndefined();
    expect(closed(await rooms(k18, '?block=A&floor=1'))).toMatchObject({ active: false });
  });
});
