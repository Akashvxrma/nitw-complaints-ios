// Wardens and admins look residents up and move them. A warden stays inside their hostels on both ends of a move.
import {
  ConflictError, ForbiddenError, NotFoundError,
  type HostelCode, type Residence, type ResidentRow, type ResidentSearch, type RoomMove,
} from '@complaints/shared';
import { findPlace, HOSTELS } from '@complaints/shared/hostels';
import type { Config } from '../../shared/config';
import { toResidence, type ResidenceRow } from '../../shared/db/residence-rows';
import { emailHash } from '../../shared/escrow';
import { logger } from '../../shared/logger';
import { readableHostels, requireHostel, runsHostel, type Viewer } from '../../shared/viewer';
import { applyMove } from '../residence/repository';
import { explainLostMove, requireFreeRoom } from '../residence/service';
import * as repo from './repository';

const PAGE = 25;

const residenceOf = (row: repo.PersonRow): Residence | null => {
  if (row.placeId === null) return null;
  const { placeId, hostelCode, block, floor, roomLabel, since, selfChanges } = row as ResidenceRow;
  return toResidence({ placeId, hostelCode, block, floor, roomLabel, since, selfChanges });
};

/** A warden sees that someone came from the other hostel, not which room they had there. */
function moveOf(user: Viewer, m: repo.MoveRow): RoomMove {
  const door = (hostel: HostelCode | null, label: string | null) =>
    hostel && (runsHostel(user, hostel) ? `${label}, ${HOSTELS[hostel].shortName}` : `${HOSTELS[hostel].shortName} hostel`);
  const known = [m.fromHostel, m.toHostel].some((h) => h && runsHostel(user, h));
  return {
    fromLabel: door(m.fromHostel, m.fromLabel), toLabel: door(m.toHostel, m.toLabel), source: m.source, note: known ? m.note : null,
    actorLabel: m.bySelf ? 'Resident' : known ? m.actorName : 'Hostel staff', createdAt: m.createdAt,
  };
}

async function withMoves(config: Config, user: Viewer, people: repo.PersonRow[]): Promise<ResidentRow[]> {
  const moves = people.length ? await repo.findMoves(config.DB, people.map((p) => p.userId)) : [];
  return people.map((p) => ({
    userId: p.userId, displayName: p.displayName, residence: residenceOf(p),
    moves: moves.filter((m) => m.userId === p.userId).map((m) => moveOf(user, m)),
  }));
}

export async function searchResidents(config: Config, user: Viewer, { q, hostel }: ResidentSearch): Promise<{ residents: ResidentRow[] }> {
  if (hostel) requireHostel(user, hostel);
  const by = q.includes('@') ? { emailHash: await emailHash(q, config.ESCROW_ENCRYPTION_KEY) } : { text: q };
  const people = await repo.searchPeople(config.DB, hostel ? [hostel] : readableHostels(user), by, PAGE);
  return { residents: await withMoves(config, user, people) };
}

export async function moveResident(config: Config, user: Viewer, userId: string, { placeId, note }: { placeId: string | null; note: string }): Promise<ResidentRow> {
  const db = config.DB;
  if (userId === user.id) throw new ForbiddenError('You cannot move yourself');
  const person = await repo.findPerson(db, userId);
  if (!person || (person.role !== 'STUDENT' && person.placeId === null)) throw new NotFoundError('Resident not found');
  const outside = () => new ForbiddenError('Both rooms must be in your hostels. Ask an admin to make this move.');
  if (person.hostelCode && !runsHostel(user, person.hostelCode)) throw outside();
  if (!placeId && !person.placeId) throw new ConflictError('This resident has no room to leave');
  if (placeId && placeId === person.placeId) throw new ConflictError('They already live in that room');
  if (placeId) {
    // Scope first: whether a room outside their hostels is full is not theirs to know.
    const hostel = findPlace(placeId)?.hostelCode;
    if (hostel && !runsHostel(user, hostel)) throw outside();
    await requireFreeRoom(db, placeId);
  }

  const applied = await applyMove(db, { userId, from: person.placeId, to: placeId, source: 'STAFF_MOVE', note, actorId: user.id, now: Date.now() });
  if (!applied) await explainLostMove(db, placeId);
  logger.info('resident moved', { source: 'STAFF_MOVE', out: placeId === null });
  const after = await repo.findPerson(db, userId);
  if (!after) throw new NotFoundError('Resident not found');
  return (await withMoves(config, user, [after]))[0]!;
}
