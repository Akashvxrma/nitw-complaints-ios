// Part 4 fixtures: extra accounts (dev-login gives one per role), filing issues, and raw issue rows.
import type { D1Database } from '@cloudflare/workers-types';
import { PHOTO_OPTIONAL_CATEGORIES, type Category, type UserRole } from '@complaints/shared';
import { findPlace, PLACES } from '@complaints/shared/hostels';
import { signAccessToken } from '../shared/auth';
import { loadConfig } from '../shared/config';
import { testSecrets } from './env';
import { call, FILES, report, upload, type Env } from './report-helpers';

export const makeEnv = (db: D1Database, overrides: Record<string, unknown> = {}): Env => ({
  DB: db, ENVIRONMENT: 'development', ALLOWED_ORIGINS: 'http://localhost:5173', DEV_AUTH_BYPASS: 'true',
  ...testSecrets, ...overrides,
});

export type TestUser = { id: string; token: string; name: string; room: string | null };
type Scope = { hostels?: string[]; categories?: string[]; /** Students: a bedroom of their own in 1.8K unless given one, or null for none. */ room?: string | null };

const freeRooms = PLACES.filter((p) => p.hostelCode === 'K18' && p.kind === 'ROOM' && p.floor >= 5).map((p) => p.id);
let nextRoom = 0;

/** Straight into the tables, as a finished registration. */
export async function giveRoom(db: D1Database, userId: string, placeId: string) {
  const now = Date.now();
  await db.batch([
    db.prepare("INSERT INTO room_assignments (id, user_id, from_place_id, to_place_id, source, actor_user_id, created_at) VALUES (?, ?, NULL, ?, 'REGISTER', ?, ?)").bind(crypto.randomUUID(), userId, placeId, userId, now),
    db.prepare('INSERT INTO residences (user_id, place_id, since) VALUES (?, ?, ?)').bind(userId, placeId, now),
  ]);
}

/** A fresh account with a real access token, inserted directly (no Google round trip). */
export async function makeUser(env: Env, role: UserRole, scope: Scope = {}): Promise<TestUser> {
  const db = env.DB as D1Database;
  const id = crypto.randomUUID();
  const name = `Test ${role.toLowerCase()} ${id.slice(0, 6)}`;
  const hostels = scope.hostels ?? [];
  const categories = scope.categories ?? [];
  await db
    .prepare('INSERT INTO users (id, email_domain, email_hash, display_name, role, assigned_hostels, assigned_categories, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, role === 'STUDENT' ? 'student.nitw.ac.in' : 'nitw.ac.in', crypto.randomUUID(), name, role, JSON.stringify(hostels), JSON.stringify(categories), Date.now())
    .run();
  const room = scope.room === undefined ? (role === 'STUDENT' ? freeRooms[nextRoom++ % freeRooms.length]! : null) : scope.room;
  if (room) await giveRoom(db, id, room);
  const token = await signAccessToken({ id, role, assignedHostels: hostels, assignedCategories: categories }, loadConfig(env));
  return { id, token, name, room };
}

/** Files through the real API. Photo categories get a real BEFORE upload. */
export async function fileIssue(env: Env, user: TestUser, overrides: Record<string, unknown> = {}): Promise<string> {
  const body = report(overrides);
  if (!PHOTO_OPTIONAL_CATEGORIES.includes(body.category as Category) && !body.media.length) {
    const { storageKey } = await upload(env, user.token, 'image/webp', FILES.webp);
    body.media = [{ storageKey, width: 800, height: 600 }];
  }
  const res = await call(env, user.token, 'POST', '/api/issues', { json: body });
  if (res.status !== 201) throw new Error(`fileIssue ${res.status}: ${await res.text()}`);
  return ((await res.json()) as { publicId: string }).publicId;
}

export const row = <T>(db: D1Database, sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).first<T>();
export const issueRow = (db: D1Database, publicId: string) => row<IssueColumns>(db, 'SELECT * FROM issues WHERE public_id = ?', publicId);
type IssueColumns = {
  id: string; status: string; upvote_count: number; detail_count: number; verified_count: number; disputed_count: number; reopen_count: number;
  resolution_cycle: number; resolved_by_user_id: string | null; verified_at: number | null; chronic_reopen: number; pending_photo_proof: number;
  archive_reason: string | null; escalation_tier: number; sla_due_at: number | null; acknowledged_at: number | null; resolved_at: number | null;
};

export const patchStatus = (env: Env, token: string, publicId: string, json: Record<string, unknown>) =>
  call(env, token, 'PATCH', `/api/issues/${publicId}/status`, { json });
export const vote = (env: Env, token: string, publicId: string, json: Record<string, unknown>) =>
  call(env, token, 'POST', `/api/issues/${publicId}/verify`, { json });
export const observe = (env: Env, token: string, publicId: string, json: Record<string, unknown> = { note: 'Same on the other side' }) =>
  call(env, token, 'POST', `/api/issues/${publicId}/observe`, { json });

export const upvote = (env: Env, token: string, publicId: string, method: 'POST' | 'DELETE' = 'POST') => call(env, token, method, `/api/issues/${publicId}/upvote`);

let seq = 0;
type RowFields = {
  category?: string; placeId?: string; status?: string; severity?: string; resolvedAt?: number | null; upvotes?: number; title?: string; createdAt?: number;
  creator?: string | null; reporterHmac?: string | null; slaDueAt?: number | null; pausedUntil?: number | null; acknowledgedAt?: number | null; verifiedAt?: number | null; reopenCount?: number;
};
/** A raw issue row, bypassing creation rules and limits. The upvote rows are real, so the count stays honest. */
export async function insertIssueRow(db: D1Database, f: RowFields = {}) {
  const place = findPlace(f.placeId ?? 'K18-A-03-W1')!;
  const id = crypto.randomUUID();
  const publicId = `NITW-${place.hostelCode}-${String(++seq).padStart(6, '0')}`;
  const created = f.createdAt ?? Date.now();
  const issue: Record<string, string | number | null> = {
    id, public_id: publicId, category: f.category ?? 'WASHROOM', title: f.title ?? `Fixture ${seq}`, description: '', severity: f.severity ?? 'medium', status: f.status ?? 'Open',
    hostel_code: place.hostelCode, block: place.block, floor: place.floor, place_id: place.id, place_kind: place.kind, upvote_count: f.upvotes ?? 0,
    creator_user_id: f.creator ?? null, reporter_hmac: f.reporterHmac ?? null, is_pseudonymous: f.reporterHmac ? 1 : 0, sla_due_at: f.slaDueAt ?? null, sla_paused_until: f.pausedUntil ?? null,
    acknowledged_at: f.acknowledgedAt ?? null, resolved_at: f.resolvedAt ?? null, verified_at: f.verifiedAt ?? null, reopen_count: f.reopenCount ?? 0, created_at: created, updated_at: created,
  };
  const columns = Object.keys(issue);
  await db.batch([
    db.prepare(`INSERT INTO issues (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).bind(...Object.values(issue)),
    ...Array.from({ length: f.upvotes ?? 0 }, (_, i) => db.prepare('INSERT INTO issue_upvotes (issue_id, voter_hmac, created_at) VALUES (?, ?, ?)').bind(id, `fixture-${i}`, created)),
  ]);
  return publicId;
}
