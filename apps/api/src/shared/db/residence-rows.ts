// "Where do I live", for the session, /my-room and the residents list.
import type { D1Database } from '@cloudflare/workers-types';
import { SELF_ROOM_CHANGES, type HostelCode, type Residence } from '@complaints/shared';

/** Over `residences r JOIN places p LEFT JOIN place_overrides o`; NULL everywhere when someone has no room. */
export const RESIDENCE_NOW = `r.place_id AS placeId, p.hostel_code AS hostelCode, p.block, p.floor, COALESCE(o.label, p.label) AS roomLabel, r.since,
  (SELECT count(*) FROM room_assignments a WHERE a.user_id = r.user_id AND a.source = 'SELF_CHANGE') AS selfChanges`;
export const RESIDENCE_JOINS = 'JOIN places p ON p.id = r.place_id LEFT JOIN place_overrides o ON o.place_id = p.id';

export type ResidenceRow = { placeId: string; hostelCode: HostelCode; block: string; floor: number; roomLabel: string; since: number; selfChanges: number };

export const toResidence = ({ selfChanges, ...row }: ResidenceRow): Residence => ({ ...row, selfChangesLeft: Math.max(SELF_ROOM_CHANGES - selfChanges, 0) });

export async function findResidence(db: D1Database, userId: string): Promise<Residence | null> {
  const row = await db.prepare(`SELECT ${RESIDENCE_NOW} FROM residences r ${RESIDENCE_JOINS} WHERE r.user_id = ?`).bind(userId).first<ResidenceRow>();
  return row && toResidence(row);
}
