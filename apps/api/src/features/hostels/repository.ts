import type { D1Database } from '@cloudflare/workers-types';
import type { Category, HostelCode, RoomsQuery } from '@complaints/shared';
import { and, asc, eq, gt, inArray, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { counted } from '../../shared/db/metric-rows';
import { PLACE_FROM, PLACE_NOW, type PlaceRow } from '../../shared/db/place-rows';
import { issues } from '../../shared/db/schema';

export type RoomRow = Omit<PlaceRow, 'active'> & { active: number; taken: number };
const TAKEN = '(SELECT count(*) FROM residences r WHERE r.place_id = p.id) AS taken';

/** Counts only: never who lives in a room. */
export async function findRooms(db: D1Database, hostel: HostelCode, { block, floor, all }: RoomsQuery, withClosed: boolean): Promise<RoomRow[]> {
  const { results } = await db
    .prepare(
      `SELECT ${PLACE_NOW}, ${TAKEN} FROM ${PLACE_FROM} WHERE p.hostel_code = ?1 AND (?2 IS NULL OR p.block = ?2) AND (?3 IS NULL OR p.floor = ?3)
       AND (?4 = 1 OR p.kind = 'ROOM') AND (?5 = 1 OR COALESCE(o.active, 1) = 1) ORDER BY p.block, p.floor, p.id`,
    )
    .bind(hostel, block ?? null, floor ?? null, Number(all === 'true'), Number(withClosed))
    .all<RoomRow>();
  return results;
}

export const findRoom = (db: D1Database, placeId: string) => db.prepare(`SELECT ${PLACE_NOW}, ${TAKEN} FROM ${PLACE_FROM} WHERE p.id = ?`).bind(placeId).first<RoomRow>();

type Override = { label: string | null; beds: number | null; active: boolean };

/** All defaults removes the row: the place is back to what the bundle says. */
export async function writeOverride(db: D1Database, placeId: string, { label, beds, active }: Override, actorId: string, now = Date.now()) {
  if (label === null && beds === null && active) return void (await db.prepare('DELETE FROM place_overrides WHERE place_id = ?').bind(placeId).run());
  await db
    .prepare(
      `INSERT INTO place_overrides (place_id, label, beds, active, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(place_id) DO UPDATE SET label = excluded.label, beds = excluded.beds, active = excluded.active, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    )
    .bind(placeId, label, beds, Number(active), actorId, now)
    .run();
}

export type LiveRow = { block: string; floor: number; placeId: string | null; open: number; overdue: number };

/** Open complaints per place; bedrooms come back only as their floor (placeId NULL). */
export async function findLive(db: D1Database, hostel: HostelCode, now: number): Promise<LiveRow[]> {
  const { results } = await db
    .prepare(
      `SELECT block, floor, CASE WHEN place_kind = 'ROOM' THEN NULL ELSE place_id END AS placeId, count(*) AS open,
         SUM(sla_due_at IS NOT NULL AND sla_due_at < ?2 AND (sla_paused_until IS NULL OR sla_paused_until <= ?2)) AS overdue
       FROM issues WHERE hostel_code = ?1 AND status NOT IN ('Resolved', 'Archived') AND merged_into_issue_id IS NULL AND moderation_state <> 'rejected'
       GROUP BY block, floor, CASE WHEN place_kind = 'ROOM' THEN NULL ELSE place_id END ORDER BY block, floor, placeId`,
    )
    .bind(hostel, now)
    .all<LiveRow>();
  return results;
}

export const countResidents = async (db: D1Database, hostel: HostelCode) =>
  (await db.prepare('SELECT count(*) AS n FROM residences r JOIN places p ON p.id = r.place_id WHERE p.hostel_code = ?').bind(hostel).first<number>('n')) ?? 0;

export type Cursor = { createdAt: Date; id: string };

/** Keyset page over (created_at, id), oldest first. `id` only drives the cursor; no place id or text is even read. */
export function findExportPage(db: D1Database, hostel: HostelCode, categories: string[] | null, after: Cursor | null, limit: number) {
  const next = after ? or(gt(issues.createdAt, after.createdAt), and(eq(issues.createdAt, after.createdAt), gt(issues.id, after.id))) : undefined;
  return drizzle(db)
    .select({
      id: issues.id, publicId: issues.publicId, category: issues.category, hostelCode: issues.hostelCode, block: issues.block, floor: issues.floor,
      placeKind: issues.placeKind, status: issues.status, severity: issues.severity, upvotes: issues.upvoteCount, verifiedCount: issues.verifiedCount,
      disputedCount: issues.disputedCount, createdAt: issues.createdAt, acknowledgedAt: issues.acknowledgedAt, resolvedAt: issues.resolvedAt,
      updatedAt: issues.updatedAt, slaStartedAt: issues.slaStartedAt, slaDueAt: issues.slaDueAt, slaPausedUntil: issues.slaPausedUntil, escalationTier: issues.escalationTier,
    })
    .from(issues)
    .where(and(counted, eq(issues.hostelCode, hostel), categories ? inArray(issues.category, categories as Category[]) : undefined, next))
    .orderBy(asc(issues.createdAt), asc(issues.id))
    .limit(limit);
}
