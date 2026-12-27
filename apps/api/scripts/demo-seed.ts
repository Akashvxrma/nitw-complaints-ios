// `seed.ts --demo`: a hostel that looks lived in, for trying the feed and the metrics. Synthetic people, fixed ids, local only.
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import { ANONYMOUS_AUTHOR, isClosed, slaWindow, type HostelCode, type IssueStatus } from '@complaints/shared';
import { findPlace, PLACES } from '@complaints/shared/hostels';
import { insertWhere, type Condition } from '../src/shared/db/guarded';
import { emailHash, encryptIdentity, issueUpvoteHmac, issueVoterHmac, reporterHmac } from '../src/shared/escrow';
import { DEMO_ISSUES, DEMO_RESIDENTS, DEMO_ROOMS } from './demo-data';

/** Checked before anything is written. `remoteBindings: false` in seed.ts already keeps the script off a remote D1. */
export function assertDemoAllowed(env: { ENVIRONMENT?: string; ESCROW_ENCRYPTION_KEY?: string }) {
  if (env.ENVIRONMENT !== 'development') throw new Error('--demo only runs against local development');
  if (!env.ESCROW_ENCRYPTION_KEY) throw new Error('--demo needs ESCROW_ENCRYPTION_KEY from the local secrets file (or --env-file)');
}

const HOUR = 3600_000;
const HOSTEL_NO: Record<HostelCode, string> = { K18: '18', MEGA: '20' };
const userId = (hostel: HostelCode, n: number) => `00000000-0000-4000-8000-0000000${HOSTEL_NO[hostel]}${String(n).padStart(3, '0')}`;
const absent = (table: 'users' | 'room_assignments' | 'issues', id: string): Condition => ({ sql: `NOT EXISTS (SELECT 1 FROM ${table} WHERE id = ?)`, params: [id] });

async function residents(db: D1Database, key: string, hostel: HostelCode, now: number): Promise<D1PreparedStatement[]> {
  const fixed: readonly string[] = DEMO_ROOMS[hostel];
  const others = PLACES.filter((p) => p.hostelCode === hostel && p.kind === 'ROOM' && p.floor === 1 && !fixed.includes(p.id)).map((p) => p.id);
  const rooms = [...fixed, ...others].slice(0, DEMO_RESIDENTS);
  const rows = await Promise.all(
    rooms.map(async (placeId, i) => {
      const id = userId(hostel, i);
      const since = now - 40 * 24 * HOUR;
      const user = {
        id, email_domain: 'student.nitw.ac.in', email_hash: await emailHash(`demo-${hostel}-${i}@dev.invalid`, key), display_name: `Demo resident ${i + 1}`,
        role: 'STUDENT', assigned_hostels: '[]', assigned_categories: '[]', created_at: since,
      };
      const move = { id: `demo-${hostel}-${i}`, user_id: id, from_place_id: null, to_place_id: placeId, source: 'REGISTER', note: null, actor_user_id: id, created_at: since };
      return [
        insertWhere(db, 'users', user, absent('users', id)),
        // The residence first: the assignment row is append-only, so "not there yet" is what both hang on.
        insertWhere(db, 'residences', { user_id: id, place_id: placeId, since }, absent('room_assignments', move.id)),
        insertWhere(db, 'room_assignments', move, absent('room_assignments', move.id)),
      ];
    }),
  );
  return rows.flat();
}

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const publicIdOf = (hostel: HostelCode, n: number) => `NITW-${hostel}-DEM0${alphabet[Math.floor(n / 32)]}${alphabet[n % 32]}`;

async function complaint(db: D1Database, key: string, index: number, now: number): Promise<D1PreparedStatement[]> {
  const [placeId, category, severity, title, status, ageH, votes, anonymous = false] = DEMO_ISSUES[index]!;
  const place = findPlace(placeId);
  if (!place) throw new Error(`Unknown demo place ${placeId}`);
  const hostel = place.hostelCode;
  const id = `demo-issue-${index}`;
  const fixed = (DEMO_ROOMS[hostel] as readonly string[]).indexOf(placeId);
  const author = fixed >= 0 ? fixed : 2 + (index % (DEMO_RESIDENTS - 2));
  const reporter = userId(hostel, author);
  const createdAt = now - ageH * HOUR;
  const sla = slaWindow(category, severity, createdAt);
  const resolvedAt = isClosed(status) ? createdAt + (ageH / 2) * HOUR : null;
  const reopened = status === 'Reopened';
  const hmac = anonymous ? await reporterHmac(reporter, key) : null;
  const label = anonymous ? ANONYMOUS_AUTHOR : `Demo resident ${author + 1}`;
  const history = (n: number, from: IssueStatus | null, to: IssueStatus, at: number) => ({
    id: `${id}-h${n}`, issue_id: id, event_type: n === 0 ? 'CREATED' : to === 'Reopened' ? 'REOPENED' : 'STATUS_CHANGE', from_status: from, to_status: to,
    note: n === 0 ? null : 'Demo entry', actor_role: n === 0 && !anonymous ? 'STUDENT' : null, actor_label: n === 0 ? label : 'Demo staff', created_at: at,
  });
  const steps: ReturnType<typeof history>[] = [history(0, null, 'Open', createdAt)];
  if (reopened) steps.push(history(1, 'Open', 'Resolved', createdAt + (ageH / 3) * HOUR), history(2, 'Resolved', 'Reopened', createdAt + (ageH / 2) * HOUR));
  else if (status !== 'Open') steps.push(history(1, 'Open', status, resolvedAt ?? createdAt + HOUR));

  // Reporter first, then as many neighbours as the vote count asks for.
  const voters = [author, ...Array.from({ length: DEMO_RESIDENTS }, (_, i) => i).filter((i) => i !== author)].slice(0, votes);
  const fresh = absent('issues', id);
  const upvotes = await Promise.all(
    voters.map(async (n) => ({ issue_id: id, voter_hmac: await issueUpvoteHmac(userId(hostel, n), id, key), created_at: createdAt })),
  );
  const isNew: Condition = { sql: 'EXISTS (SELECT 1 FROM issues WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM issue_reports WHERE id = ?)', params: [id, `${id}-r`] };
  return [
    insertWhere(db, 'issues', {
      id, public_id: publicIdOf(hostel, index), category, title: `[Demo] ${title}`, description: 'Synthetic complaint for local development. Not a real fault.', severity, status,
      hostel_code: hostel, block: place.block, floor: place.floor, place_id: placeId, place_kind: place.kind, creator_user_id: anonymous ? null : reporter,
      is_pseudonymous: anonymous, reporter_hmac: hmac, upvote_count: votes, reopen_count: Number(reopened), resolution_cycle: reopened ? 2 : 1,
      escalation_tier: reopened ? 2 : 1, sla_started_at: sla.startedAt, sla_due_at: sla.dueAt, created_at: createdAt, updated_at: resolvedAt ?? createdAt,
      acknowledged_at: status === 'Open' ? null : createdAt + HOUR, resolved_at: resolvedAt ?? (reopened ? createdAt + (ageH / 3) * HOUR : null),
    }, fresh),
    ...upvotes.map((row) => insertWhere(db, 'issue_upvotes', row, isNew)),
    ...steps.map((row) => insertWhere(db, 'status_history', row, isNew)),
    ...(hmac ? [db.prepare('INSERT INTO reporter_identity_escrow (reporter_hmac, encrypted_user_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(hmac, await encryptIdentity(reporter, hmac, key), createdAt)] : []),
    // Last, because `isNew` reads it.
    insertWhere(db, 'issue_reports', {
      id: `${id}-r`, issue_id: id, author_user_id: anonymous ? null : reporter, is_pseudonymous: anonymous, author_label: label, kind: 'initial_report',
      body: 'Synthetic complaint for local development. Not a real fault.', severity_vote: severity, reporter_hmac: await issueVoterHmac(reporter, id, key), created_at: createdAt,
    }, isNew),
  ];
}

/** Needs the hostels seeded. A second run finds every id in place and changes nothing. */
export async function seedDemo(db: D1Database, key: string, now = Date.now()): Promise<{ residents: number; complaints: number }> {
  const count = () => db.prepare("SELECT (SELECT count(*) FROM users WHERE display_name LIKE 'Demo resident %') AS u, (SELECT count(*) FROM issues WHERE id LIKE 'demo-issue-%') AS i").first<{ u: number; i: number }>();
  const before = (await count())!;
  await db.batch([...(await residents(db, key, 'K18', now)), ...(await residents(db, key, 'MEGA', now))]);
  for (let i = 0; i < DEMO_ISSUES.length; i++) await db.batch(await complaint(db, key, i, now));
  const after = (await count())!;
  return { residents: after.u - before.u, complaints: after.i - before.i };
}
