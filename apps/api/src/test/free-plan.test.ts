// What keeps the app inside Cloudflare's free plan: bounded runs that lose and repeat nothing, capped uploads, and
// hot queries that only read open complaints.
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { purgeExpiredSessions } from '../features/auth/repository';
import { deliverOfficeAlerts, MAX_MESSAGES } from '../features/notifications/office-delivery';
import { CLAIM_MAX } from '../features/notifications/delivery-repository';
import type { NotificationSender, Outbound } from '../features/notifications/sender';
import { digestCutoff, scheduled } from '../features/sla/scheduled';
import { MAX_PER_RUN, runSlaSweep } from '../features/sla/sweep';
import { UPLOADS_PER_DAY } from '../features/uploads/routes';
import { scrubMetadata } from '../features/uploads/scrub';
import { logger } from '../shared/logger';
import { counterKey, windowEnd } from '../shared/rate-limit';
import { insertIssueRow, makeUser } from './lifecycle-helpers';
import { all, setup, type World } from './part5-helpers';
import { call, FILES } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

const HOUR = 3600_000;
const DAY = 24 * HOUR;
let world: World;
let db: D1Database;
beforeAll(async () => {
  world = await setup();
  db = world.test.db;
});
beforeEach(async () => {
  await db.batch([
    db.prepare("UPDATE issues SET status = 'Archived'"),
    db.prepare('DELETE FROM office_alerts'),
    db.prepare('DELETE FROM notifications'),
    db.prepare("UPDATE escalation_contacts SET email = 'office-' || tier || '-' || hostel_code || '@nitw.ac.in', verified_at = 1 WHERE tier IN (2, 3)"),
  ]);
});
afterAll(() => world.test.dispose());

/** Counts as D1 does: every run, and a whole batch as one. */
function counting(real: D1Database) {
  const seen = { queries: 0, sql: [] as { sql: string; params: unknown[] }[] };
  type Wrapped = D1PreparedStatement & { real: D1PreparedStatement };
  const wrap = (statement: D1PreparedStatement, sql: string, params: unknown[]): Wrapped => {
    const run = (method: 'all' | 'run' | 'first' | 'raw') => (...args: unknown[]) => {
      seen.queries++;
      seen.sql.push({ sql, params });
      return (statement[method] as (...a: unknown[]) => unknown).apply(statement, args);
    };
    return {
      real: statement, bind: (...values: unknown[]) => wrap(statement.bind(...values), sql, values),
      all: run('all'), run: run('run'), first: run('first'), raw: run('raw'),
    } as unknown as Wrapped;
  };
  const wrapped = {
    prepare: (sql: string) => wrap(real.prepare(sql), sql, []),
    batch: (statements: Wrapped[]) => {
      seen.queries++;
      return real.batch(statements.map((s) => s.real));
    },
  } as unknown as D1Database;
  return { db: wrapped, seen };
}

const overdueRows = async (count: number) => {
  for (let i = 0; i < count; i++) await insertIssueRow(db, { category: 'WATER_SUPPLY', createdAt: Date.now() - 10 * DAY, slaDueAt: Date.now() - 8 * DAY });
};
const pendingNotices = (userId: string, count: number, createdAt: number) =>
  db
    .prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?3)
       INSERT INTO notifications (id, user_id, type, title, body, created_at) SELECT lower(hex(randomblob(16))), ?1, 'STATUS_CHANGE', 'Old news', '', ?2 FROM n`,
    )
    .bind(userId, createdAt, count)
    .run();

describe('a scheduled run with a large backlog', () => {
  it('stays small, and later runs finish the rest without repeating anything', async () => {
    const BACKLOG = 3 * MAX_PER_RUN + 5;
    await overdueRows(BACKLOG);
    const watcher = await makeUser(world.env, 'STUDENT');
    await pendingNotices(watcher.id, 3 * CLAIM_MAX, Date.now() - DAY);

    const fetchMock = vi.fn(async () => Response.json({ id: 'sent' }));
    vi.stubGlobal('fetch', fetchMock);
    const { db: counted, seen } = counting(db);
    const env = { ...world.env, DB: counted, RESEND_API_KEY: 're_test', EMAIL_FROM: 'civic@nitw.ac.in' };
    // The 08:00 IST run does the most.
    const run = () => scheduled({ scheduledTime: Date.UTC(2030, 0, 1, 2, 30), cron: '*/15 * * * *', noRetry: () => {} }, env as never);
    const escalated = async () => (await db.prepare("SELECT count(*) AS n FROM issues WHERE escalation_tier = 3 AND status = 'Open'").first<number>('n'))!;

    await run();
    process.stdout.write(`queries in the first run: ${seen.queries}, fetches: ${fetchMock.mock.calls.length}\n`);
    // One lookup and at most two batches for each complaint, plus a fixed handful: far under D1's 1,000.
    expect(seen.queries).toBeLessThanOrEqual(MAX_PER_RUN * 4 + 20);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(MAX_MESSAGES);
    expect(await escalated()).toBe(MAX_PER_RUN);

    for (let i = 0; i < 3; i++) await run();
    vi.unstubAllGlobals();
    expect(await escalated()).toBe(BACKLOG);
    const logs = await all<{ n: number }>(db, 'SELECT count(*) AS n FROM escalation_logs GROUP BY issue_id, tier');
    expect(logs.filter((l) => l.n !== 1)).toEqual([]);
    expect(await db.prepare('SELECT count(*) AS n FROM office_alerts').first('n')).toBe(2 * BACKLOG);
    expect(await db.prepare('SELECT count(*) AS n FROM office_alerts WHERE sent_at IS NULL').first('n')).toBe(0);
  }, 30_000); // real D1 writes for a few dozen complaints

  it('is not blocked by complaints that keep failing', async () => {
    await overdueRows(MAX_PER_RUN + 1);
    // Every complaint but the newest refuses its history row.
    const { results } = await db.prepare("SELECT id FROM issues WHERE status = 'Open' ORDER BY sla_due_at").all<{ id: string }>();
    const stuck = JSON.stringify(results.slice(0, -1).map((r) => r.id));
    await db.exec(`CREATE TRIGGER stuck BEFORE INSERT ON status_history WHEN NEW.issue_id IN (SELECT value FROM json_each('${stuck}')) BEGIN SELECT RAISE(ABORT, 'stuck'); END`);
    expect(await runSlaSweep(world.config, Date.now())).toEqual({ escalated: 2 });
    await db.exec('DROP TRIGGER stuck');
  });
});

describe('office emails', () => {
  const owe = async (count: number) => {
    for (let i = 0; i < count; i++) {
      await db.prepare("INSERT INTO office_alerts (id, contact_id, type, title, body, created_at) VALUES (?, 'seed:K18:2', 'REOPENED', ?, '', ?)").bind(`a${i}`, `Alert ${i}`, Date.now() - HOUR + i).run();
    }
  };

  it('sends a limited number at a time, oldest first, each once', async () => {
    await owe(MAX_MESSAGES + 3);
    const sent: Outbound[] = [];
    const sender: NotificationSender = { channel: 'TEST', send: async (m) => void sent.push(m) };
    await deliverOfficeAlerts(world.config, sender);
    expect(sent.map((m) => m.title)).toEqual(Array.from({ length: MAX_MESSAGES }, (_, i) => `Alert ${i}`));
    await deliverOfficeAlerts(world.config, sender);
    await deliverOfficeAlerts(world.config, sender);
    expect(new Set(sent.map((m) => m.title)).size).toBe(sent.length);
    expect(sent).toHaveLength(MAX_MESSAGES + 3);
  });

  it('tries the ones never tried before those that failed', async () => {
    await owe(MAX_MESSAGES + 1);
    const tried: string[] = [];
    const down: NotificationSender = { channel: 'TEST', send: async (m) => Promise.reject(new Error(String(tried.push(m.title)))) };
    const now = Date.now();
    await deliverOfficeAlerts(world.config, down, now);
    await deliverOfficeAlerts(world.config, down, now + 15 * 60_000);
    expect(tried[MAX_MESSAGES]).toBe(`Alert ${MAX_MESSAGES}`);
  });
});

describe('daily digest backlog', () => {
  it('goes out over the following runs, and nothing newer than 08:00 with it', async () => {
    const reader = await makeUser(world.env, 'STUDENT');
    await db.prepare("UPDATE users SET notification_frequency = 'DAILY_DIGEST' WHERE id = ?").bind(reader.id).run();
    const at = Date.UTC(2030, 0, 1, 9, 45);
    expect(digestCutoff(at)).toBe(Date.UTC(2030, 0, 1, 2, 30));
    expect(digestCutoff(Date.UTC(2030, 0, 1, 2, 15))).toBe(Date.UTC(2029, 11, 31, 2, 30));
    await pendingNotices(reader.id, CLAIM_MAX + 1, digestCutoff(at) - HOUR);
    await pendingNotices(reader.id, 1, digestCutoff(at) + HOUR);
    const pending = () => db.prepare('SELECT count(*) AS n FROM notifications WHERE user_id = ? AND dispatched_at IS NULL').bind(reader.id).first<number>('n');
    const run = () => scheduled({ scheduledTime: at, cron: '*/15 * * * *', noRetry: () => {} }, world.env as never);
    await run();
    expect(await pending()).toBe(2);
    await run();
    expect(await pending()).toBe(1);
  });
});

describe('expired sessions', () => {
  it('are removed in bounded batches; revoked ones stay until they expire', async () => {
    const { id } = await makeUser(world.env, 'STUDENT');
    const now = Date.now();
    const session = (name: string, expires: number, revoked: number | null) =>
      db.prepare("INSERT INTO auth_sessions (id, user_id, refresh_token_hash, expires_at, revoked_at, created_at) VALUES (?, ?, 'x', ?, ?, 0)").bind(name, id, expires, revoked);
    await db.batch([session('old-1', now - 2, null), session('old-2', now - 1, now - 5), session('revoked', now + DAY, now), session('live', now + DAY, null)]);
    expect(await purgeExpiredSessions(db, now, 1)).toBe(1);
    expect(await purgeExpiredSessions(db, now)).toBe(1);
    expect(await all(db, 'SELECT id FROM auth_sessions WHERE user_id = ? ORDER BY id', id)).toEqual([{ id: 'live' }, { id: 'revoked' }]);
  });
});

describe('uploads', () => {
  const slot = async (token: string) => {
    const res = await call(world.env, token, 'POST', '/api/uploads/presign', { json: { filename: 'x', contentType: 'image/webp', bytes: FILES.webp.length, phase: 'BEFORE' } });
    return (await res.json()) as { token: string; storageKey: string };
  };
  const put = (token: string, uploadToken: string) => call(world.env, token, 'PUT', '/api/uploads/object', { body: FILES.webp, headers: { 'X-Upload-Token': uploadToken } });

  it('stops one account at the daily cap', async () => {
    const student = await makeUser(world.env, 'STUDENT');
    const end = windowEnd({ limit: UPLOADS_PER_DAY, windowS: DAY / 1000 }, Date.now());
    await db
      .prepare('INSERT INTO rate_limit_counters (key, hits, expires_at) VALUES (?, ?, ?)')
      .bind(await counterKey('upload-day', student.id, end, world.config.ESCROW_ENCRYPTION_KEY), UPLOADS_PER_DAY - 1, end)
      .run();
    expect((await put(student.token, (await slot(student.token)).token)).status).toBe(201);
    expect((await put(student.token, (await slot(student.token)).token)).status).toBe(429);
  });

  it('stores one of two simultaneous PUTs on the same slot', async () => {
    const student = await makeUser(world.env, 'STUDENT');
    const { token } = await slot(student.token);
    const statuses = (await Promise.all([put(student.token, token), put(student.token, token)])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  it('strips location data that follows picture data or a fill byte', () => {
    const exif = [0xff, 0xe1, 0, 6, 0x47, 0x50, 0x53, 0x21];
    const scan = [0xff, 0xda, 0, 2, 1, 0xff, 0, 2, 0xff, 0xd0, 3];
    const out = scrubMetadata(new Uint8Array([0xff, 0xd8, ...scan, 0xff, ...exif, ...scan, 0xff, 0xd9, 0xff, 0xd8, ...exif]), 'image/jpeg');
    expect([...out]).toEqual([0xff, 0xd8, ...scan, 0xff, 0xff, 0xfe, 0, 6, 0, 0, 0, 0, ...scan, 0xff, 0xd9]);
  });
});

describe('hot queries', () => {
  it('read only what is still open', async () => {
    const { db: counted, seen } = counting(db);
    const env = { ...world.env, DB: counted };
    const student = await makeUser(world.env, 'STUDENT');
    const warden = await makeUser(world.env, 'WARDEN', { hostels: ['K18'] });
    const planOf = async (token: string, path: string, table: RegExp) => {
      seen.sql.length = 0;
      expect((await call(env, token, 'GET', path)).status).toBe(200);
      const query = seen.sql.find((q) => table.test(q.sql))!;
      return (await db.prepare(`EXPLAIN QUERY PLAN ${query.sql}`).bind(...query.params).all<{ detail: string }>()).results.map((r) => r.detail).join('\n');
    };
    expect(await planOf(student.token, '/api/feed', /from "issues"/i)).toContain('issues_open_idx');
    expect(await planOf(student.token, '/api/feed?sort=new', /from "issues"/i)).toContain('issues_open_idx');
    expect(await planOf(warden.token, '/api/triage', /from "issues"/i)).toContain('issues_open_idx');
    expect(await planOf(student.token, '/api/notifications', /order by "notifications"."created_at"/i)).toContain('notifications_inbox_idx');

    seen.sql.length = 0;
    await runSlaSweep({ ...world.config, DB: counted }, Date.now());
    for (const [table, index] of [[/FROM issues WHERE/, 'issues_escalation_idx'], [/UPDATE notifications/, 'notifications_pending_idx']] as const) {
      const query = seen.sql.find((q) => table.test(q.sql))!;
      const plan = await db.prepare(`EXPLAIN QUERY PLAN ${query.sql}`).bind(...query.params).all<{ detail: string }>();
      expect(plan.results.map((r) => r.detail).join('\n')).toContain(index);
    }
  });
});
