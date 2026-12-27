// Places as they are now: the bundled row with staff corrections on top.
import type { D1Database } from '@cloudflare/workers-types';
import type { HostelCode, PlaceKind } from '@complaints/shared';
import { sql } from 'drizzle-orm';
import { placeOverrides, places } from './schema';

export type PlaceRow = { id: string; hostelCode: HostelCode; block: string; floor: number; kind: PlaceKind; label: string; beds: number; active: boolean };
type Raw = Omit<PlaceRow, 'active'> & { active: number };

/** Raw SQL over `places p LEFT JOIN place_overrides o`. */
export const PLACE_FROM = 'places p LEFT JOIN place_overrides o ON o.place_id = p.id';
export const PLACE_NOW = `p.id, p.hostel_code AS hostelCode, p.block, p.floor, p.kind, COALESCE(o.label, p.label) AS label,
  COALESCE(o.beds, p.beds) AS beds, COALESCE(o.active, 1) AS active`;

export async function findPlaceNow(db: D1Database, id: string): Promise<PlaceRow | null> {
  const row = await db.prepare(`SELECT ${PLACE_NOW} FROM ${PLACE_FROM} WHERE p.id = ?`).bind(id).first<Raw>();
  return row && { ...row, active: row.active === 1 };
}

/** For drizzle selects joined as `issues -> places -> place_overrides`. */
export const placeLabel = sql<string>`COALESCE(${placeOverrides.label}, ${places.label})`;
