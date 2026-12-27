// The building as numbers: rooms to pick from, the live tint of the 3D model, and corrections by whoever runs it.
import { ForbiddenError, NotFoundError, ValidationError, type HostelCode, type HostelLive, type PlaceOption, type PlaceOverrideInput, type RoomsQuery } from '@complaints/shared';
import type { D1Database } from '@cloudflare/workers-types';
import { requireHostel, runsHostel, type Viewer } from '../../shared/viewer';
import * as repo from './repository';

const toOption = ({ id, block, floor, kind, label, beds, taken, active }: repo.RoomRow): PlaceOption => ({
  id, block, floor, kind, label, beds, taken, ...(active ? {} : { active: false }),
});

/** Any session: someone without a room has to see the free ones of either hostel. Closed places only for who can reopen them. */
export async function getRooms(db: D1Database, user: Viewer, hostel: HostelCode, query: RoomsQuery): Promise<{ rooms: PlaceOption[] }> {
  const rows = await repo.findRooms(db, hostel, query, runsHostel(user, hostel));
  return { rooms: rows.map(toOption) };
}

export async function getLive(db: D1Database, user: Viewer, hostel: HostelCode, now = Date.now()): Promise<HostelLive> {
  requireHostel(user, hostel);
  const rows = await repo.findLive(db, hostel, now);
  const floors = new Map<string, HostelLive['floors'][number]>();
  for (const { block, floor, open, overdue } of rows) {
    const sum = floors.get(`${block}${floor}`) ?? { block, floor, open: 0, overdue: 0 };
    floors.set(`${block}${floor}`, { ...sum, open: sum.open + open, overdue: sum.overdue + overdue });
  }
  return {
    hostelCode: hostel,
    floors: [...floors.values()],
    places: rows.flatMap(({ placeId, open, overdue }) => (placeId ? [{ placeId, open, overdue }] : [])),
  };
}

export async function overridePlace(db: D1Database, user: Viewer, placeId: string, input: PlaceOverrideInput): Promise<PlaceOption> {
  const place = await repo.findRoom(db, placeId);
  if (!place) throw new NotFoundError('No such place');
  if (!runsHostel(user, place.hostelCode)) throw new ForbiddenError('That is not your hostel');
  if (input.beds !== null && place.kind !== 'ROOM') throw new ValidationError('Only bedrooms have beds', [{ path: 'beds', message: 'Not a bedroom' }]);
  await repo.writeOverride(db, placeId, input, user.id);
  return toOption((await repo.findRoom(db, placeId))!);
}
