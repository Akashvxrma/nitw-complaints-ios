// Resident lookup for wardens and admins: people, their room and every move. Never an email address or its hash.
import type { D1Database } from '@cloudflare/workers-types';
import type { HostelCode, RoomSource, UserRole } from '@complaints/shared';
import { RESIDENCE_NOW, type ResidenceRow } from '../../shared/db/residence-rows';

export type PersonRow = { userId: string; displayName: string; role: UserRole } & (ResidenceRow | { [K in keyof ResidenceRow]: null });

const PEOPLE = `SELECT u.id AS userId, u.display_name AS displayName, u.role, ${RESIDENCE_NOW}
  FROM users u LEFT JOIN residences r ON r.user_id = u.id LEFT JOIN places p ON p.id = r.place_id LEFT JOIN place_overrides o ON o.place_id = p.id`;
/** Moved out of one of these hostels: its warden can still find them, to give them a room again. */
const LEFT_HERE = `r.user_id IS NULL AND EXISTS (SELECT 1 FROM room_assignments a JOIN places q ON q.id = a.from_place_id
  WHERE a.user_id = u.id AND q.hostel_code IN (SELECT value FROM json_each(?1)))`;

export const findPerson = (db: D1Database, id: string) => db.prepare(`${PEOPLE} WHERE u.id = ? AND u.closed_at IS NULL`).bind(id).first<PersonRow>();

export type SearchBy = { emailHash: string } | { text: string };

/** A name or a door number inside the given hostels; an exact address also finds a student who has no room yet. */
export async function searchPeople(db: D1Database, hostels: HostelCode[], by: SearchBy, limit: number): Promise<PersonRow[]> {
  const scope = JSON.stringify(hostels);
  const inScope = 'p.hostel_code IN (SELECT value FROM json_each(?1))';
  const stmt =
    'emailHash' in by
      ? db.prepare(`${PEOPLE} WHERE u.closed_at IS NULL AND u.email_hash = ?2 AND (${inScope} OR (r.user_id IS NULL AND u.role = 'STUDENT')) LIMIT ?3`).bind(scope, by.emailHash, limit)
      : db
          .prepare(
            `${PEOPLE} WHERE u.closed_at IS NULL AND (instr(lower(u.display_name), lower(?2)) > 0 OR lower(COALESCE(o.label, p.label)) = lower(?2))
             AND (${inScope} OR (${LEFT_HERE})) ORDER BY u.display_name, u.id LIMIT ?3`,
          )
          .bind(scope, by.text, limit);
  return (await stmt.all<PersonRow>()).results;
}

export type MoveRow = {
  userId: string; source: RoomSource; note: string | null; createdAt: number; bySelf: number; actorName: string;
  fromLabel: string | null; fromHostel: HostelCode | null; toLabel: string | null; toHostel: HostelCode | null;
};

export async function findMoves(db: D1Database, userIds: string[]): Promise<MoveRow[]> {
  const { results } = await db
    .prepare(
      `SELECT a.user_id AS userId, a.source, a.note, a.created_at AS createdAt, a.actor_user_id = a.user_id AS bySelf, w.display_name AS actorName,
         COALESCE(fo.label, f.label) AS fromLabel, f.hostel_code AS fromHostel, COALESCE(tpo.label, t.label) AS toLabel, t.hostel_code AS toHostel
       FROM room_assignments a JOIN users w ON w.id = a.actor_user_id
         LEFT JOIN places f ON f.id = a.from_place_id LEFT JOIN place_overrides fo ON fo.place_id = f.id
         LEFT JOIN places t ON t.id = a.to_place_id LEFT JOIN place_overrides tpo ON tpo.place_id = t.id
       WHERE a.user_id IN (SELECT value FROM json_each(?)) ORDER BY a.created_at, a.rowid`,
    )
    .bind(JSON.stringify(userIds))
    .all<MoveRow>();
  return results;
}
