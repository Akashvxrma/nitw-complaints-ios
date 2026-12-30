// Blocker 4: the remote seed is plain SQL; applying it twice leaves the same rows.
import type { D1Database } from '@cloudflare/workers-types';
import { findPlace, PLACES } from '@complaints/shared/hostels';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderSeedSql } from '../../scripts/seed-sql';
import { inline, sqlLiteral } from '../../scripts/sql-render';
import { DEMO_ISSUES } from '../../scripts/demo-data';
import { assertDemoAllowed, seedDemo } from '../../scripts/demo-seed';
import { LADDER, SERVICES } from '../features/sla/contacts-data';
import { findPlaceNow } from '../shared/db/place-rows';
import { createTestDb } from './d1';
import { testSecrets } from './env';

// Thousands of rows: 5 s is too short on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let test: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => (test = await createTestDb({ seeded: false })));
afterAll(() => test.dispose());

const counts = (db: D1Database) =>
  db.prepare('SELECT (SELECT count(*) FROM hostels) AS hostels, (SELECT count(*) FROM places) AS places, (SELECT count(*) FROM escalation_contacts) AS contacts').first();
const apply = async (db: D1Database, sql: string) => {
  const body = sql.split('\n').filter((line) => !line.startsWith('--')).join('\n');
  const statements = body.split(';\n').filter((s) => s.trim()).map((s) => db.prepare(s));
  // Batched: one round trip per statement overran the 5 s test timeout on busy runners.
  for (let i = 0; i < statements.length; i += 50) await db.batch(statements.slice(i, i + 50));
};

describe('seed.ts --sql', () => {
  it('renders literals safely and refuses a placeholder mismatch', () => {
    expect(sqlLiteral("O'Brien")).toBe("'O''Brien'");
    expect(sqlLiteral(null)).toBe('NULL');
    expect(sqlLiteral(true)).toBe('1');
    expect(() => inline('SELECT ?, ?', [1])).toThrow(/Expected 2/);
    expect(() => sqlLiteral(Number.NaN)).toThrow();
  });

  it('is deterministic', async () => {
    expect(await renderSeedSql()).toBe(await renderSeedSql());
  });

  it('seeds both hostels, every place and the contacts, and a second apply changes nothing', async () => {
    const sql = await renderSeedSql();
    expect(sql).not.toMatch(/^\s*(DELETE|DROP)/im);
    // D1 refuses a statement over 100 KB.
    expect(Math.max(...sql.split(';\n').map((s) => s.length))).toBeLessThan(100_000);
    await apply(test.db, sql);
    const first = await counts(test.db);
    expect(first).toEqual({ hostels: 2, places: PLACES.length, contacts: LADDER.length + SERVICES.length });
    const stored = await test.db.prepare("SELECT id, hostel_code AS hostelCode, block, floor, kind, label, beds FROM places WHERE id = 'K18-B-08-R20'").first();
    expect(stored).toEqual(findPlace('K18-B-08-R20'));
    await test.db.prepare("UPDATE escalation_contacts SET email = 'real@nitw.ac.in', verified_at = 1 WHERE id = 'seed:K18:4'").run();
    await apply(test.db, sql);
    expect(await counts(test.db)).toEqual(first);
    expect(await test.db.prepare("SELECT email FROM escalation_contacts WHERE id = 'seed:K18:4'").first('email')).toBe('real@nitw.ac.in');
  });

  it('keeps what staff corrected on a re-seed', async () => {
    const warden = crypto.randomUUID();
    await test.db.prepare("INSERT INTO users (id, email_domain, email_hash, display_name, role, created_at) VALUES (?, 'nitw.ac.in', ?, 'W', 'WARDEN', 1)").bind(warden, warden).run();
    await test.db.prepare("INSERT INTO place_overrides (place_id, label, beds, active, updated_by, updated_at) VALUES ('K18-B-08-R20', 'B8-20A', 1, 0, ?, 1)").bind(warden).run();
    await apply(test.db, await renderSeedSql());
    expect(await findPlaceNow(test.db, 'K18-B-08-R20')).toMatchObject({ label: 'B8-20A', beds: 1, active: false });
  });
});

describe('seed.ts --demo', () => {
  const KEY = testSecrets.ESCROW_ENCRYPTION_KEY;

  it('runs only against local development, with a key', () => {
    expect(() => assertDemoAllowed({ ENVIRONMENT: 'production', ESCROW_ENCRYPTION_KEY: KEY })).toThrow(/development/);
    expect(() => assertDemoAllowed({ ESCROW_ENCRYPTION_KEY: KEY })).toThrow(/development/);
    expect(() => assertDemoAllowed({ ENVIRONMENT: 'development' })).toThrow(/ESCROW/);
  });

  it('adds clearly synthetic complaints in both hostels, with honest counts, exactly once', async () => {
    expect(await seedDemo(test.db, KEY)).toEqual({ residents: 28, complaints: DEMO_ISSUES.length });
    expect(await seedDemo(test.db, KEY, Date.now() + 5000)).toEqual({ residents: 0, complaints: 0 });
    const { results } = await test.db
      .prepare('SELECT hostel_code AS h, title, upvote_count AS n, (SELECT count(*) FROM issue_upvotes v WHERE v.issue_id = issues.id) AS votes, (SELECT count(*) FROM status_history s WHERE s.issue_id = issues.id) AS steps FROM issues')
      .all<{ h: string; title: string; n: number; votes: number; steps: number }>();
    expect(results).toHaveLength(25);
    expect(new Set(results.map((r) => r.h))).toEqual(new Set(['K18', 'MEGA']));
    expect(results.every((r) => r.title.startsWith('[Demo] ') && r.n === r.votes && r.steps >= 1)).toBe(true);
    expect(await test.db.prepare('SELECT count(*) AS n FROM residences').first('n')).toBe(28);
    expect(await test.db.prepare('SELECT count(*) AS n FROM room_assignments').first('n')).toBe(28);
  });
});
