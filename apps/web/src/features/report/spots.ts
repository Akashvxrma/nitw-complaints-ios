// Shared places by kind, for the short lists of step 2.
import { PLACE_KINDS, type HostelCode, type Place, type PlaceKind } from '@complaints/shared';
import { PLACES } from '@complaints/shared/hostels';

export type SharedKind = Exclude<PlaceKind, 'ROOM'>;
type Where = { block: string; floor: number };

const spotsOf = (hostel: HostelCode, kind: SharedKind) => PLACES.filter((p) => p.hostelCode === hostel && p.kind === kind);

/** What this hostel has. Nobody is offered a kind that leads nowhere. */
export const sharedKinds = (hostel: HostelCode) => PLACE_KINDS.filter((kind): kind is SharedKind => kind !== 'ROOM' && spotsOf(hostel, kind).length > 0);

/** The parts and floors with one of these, and those on the floor asked for, or on the nearest floor that has one. */
export function spotChoices(hostel: HostelCode, kind: SharedKind, near: Where) {
  const all = spotsOf(hostel, kind);
  const blocks = [...new Set(all.map((p) => p.block))].sort();
  const block = blocks.includes(near.block) ? near.block : blocks[0]!;
  const floors = [...new Set(all.filter((p) => p.block === block).map((p) => p.floor))].sort((a, b) => a - b);
  const floor = floors.reduce((best, f) => (Math.abs(f - near.floor) < Math.abs(best - near.floor) ? f : best), floors[0]!);
  const spots: Place[] = all.filter((p) => p.block === block && p.floor === floor);
  return { blocks, floors, block, floor, spots };
}
