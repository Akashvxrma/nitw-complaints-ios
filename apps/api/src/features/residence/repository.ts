// The room rule in SQL. Each move is one guarded batch: the append-only room_assignments row lands only while the
// conditions hold, and the current residence changes only if it did. Batches are serial, so the last bed goes to one person.
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { RoomSource } from '@complaints/shared';
import { both, insertWhere, rowExists, type Condition } from '../../shared/db/guarded';
import { PLACE_FROM } from '../../shared/db/place-rows';

/** An open bedroom with a free bed, counted at the moment of writing. */
const hasBed = (placeId: string): Condition => ({
  sql: `EXISTS (SELECT 1 FROM ${PLACE_FROM} WHERE p.id = ? AND p.kind = 'ROOM' AND COALESCE(o.active, 1) = 1
    AND (SELECT count(*) FROM residences r WHERE r.place_id = p.id) < COALESCE(o.beds, p.beds))`,
  params: [placeId],
});
/** Still living where the decision was based on; null is nowhere. */
const livesAt = (userId: string, placeId: string | null): Condition =>
  placeId === null
    ? { sql: 'NOT EXISTS (SELECT 1 FROM residences WHERE user_id = ?)', params: [userId] }
    : { sql: 'EXISTS (SELECT 1 FROM residences WHERE user_id = ? AND place_id = ?)', params: [userId, placeId] };

/** What the person must not have done before, per source. */
const HISTORY_RULE: Record<RoomSource, string> = {
  // Moved in by staff also counts as having been registered.
  REGISTER: "EXISTS (SELECT 1 FROM users WHERE id = ?1 AND role = 'STUDENT') AND NOT EXISTS (SELECT 1 FROM room_assignments WHERE user_id = ?1)",
  SELF_CHANGE: "EXISTS (SELECT 1 FROM users WHERE id = ?1 AND role = 'STUDENT') AND NOT EXISTS (SELECT 1 FROM room_assignments WHERE user_id = ?1 AND source = 'SELF_CHANGE')",
  STAFF_MOVE: 'EXISTS (SELECT 1 FROM users WHERE id = ?1)',
};
const historyRule = (source: RoomSource, userId: string): Condition => {
  const sql = HISTORY_RULE[source];
  return { sql: sql.replaceAll('?1', '?'), params: Array<string>(sql.split('?1').length - 1).fill(userId) };
};

export type Move = { userId: string; from: string | null; to: string | null; source: RoomSource; note: string | null; actorId: string; now: number };

/** False: a condition no longer held (full, closed, moved meanwhile, already used), and nothing was written. */
export async function applyMove(db: D1Database, { userId, from, to, source, note, actorId, now }: Move): Promise<boolean> {
  const id = crypto.randomUUID();
  const conditions = [livesAt(userId, from), historyRule(source, userId), ...(to ? [hasBed(to)] : [])];
  const guard = rowExists('room_assignments', id);
  const settle: D1PreparedStatement = to
    ? db
        .prepare(`INSERT INTO residences (user_id, place_id, since) SELECT ?, ?, ? WHERE ${guard.sql} ON CONFLICT(user_id) DO UPDATE SET place_id = excluded.place_id, since = excluded.since`)
        .bind(userId, to, now, ...guard.params)
    : db.prepare(`DELETE FROM residences WHERE user_id = ? AND ${guard.sql}`).bind(userId, ...guard.params);
  const [first] = await db.batch([
    insertWhere(
      db,
      'room_assignments',
      { id, user_id: userId, from_place_id: from, to_place_id: to, source, note, actor_user_id: actorId, created_at: now },
      conditions.reduce(both),
    ),
    settle,
  ]);
  return first?.meta.changes === 1;
}

export const countOccupants = async (db: D1Database, placeId: string) =>
  (await db.prepare('SELECT count(*) AS n FROM residences WHERE place_id = ?').bind(placeId).first<number>('n')) ?? 0;

export async function hasHistory(db: D1Database, userId: string) {
  const row = await db
    .prepare("SELECT count(*) AS moves, COALESCE(SUM(source = 'SELF_CHANGE'), 0) AS selfChanges FROM room_assignments WHERE user_id = ?")
    .bind(userId)
    .first<{ moves: number; selfChanges: number }>();
  return { moves: row?.moves ?? 0, selfChanges: row?.selfChanges ?? 0 };
}
