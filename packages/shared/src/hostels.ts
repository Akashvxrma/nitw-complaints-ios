// The two buildings, expanded from data/hostels/*.json. Import from '@complaints/shared/hostels' (about 60 KB of layout).
import k18 from '../data/hostels/k18.json' with { type: 'json' };
import mega from '../data/hostels/mega.json' with { type: 'json' };
import type { HostelCode, PlaceKind } from './constants';
import { floorName, hostelLayoutSchema, KIND_LABELS, type HostelLayout, type Place, type Slot } from './hostel-types';

export const HOSTELS: Record<HostelCode, HostelLayout> = { MEGA: hostelLayoutSchema.parse(mega), K18: hostelLayoutSchema.parse(k18) };

const two = (n: number) => String(n).padStart(2, '0');
export const placeIdOf = (hostel: HostelCode, floor: number, slot: Pick<Slot, 'block' | 'slot'>) => `${hostel}-${slot.block}-${two(floor)}-${slot.slot}`;
export const planFor = (hostel: HostelCode, floor: number) => HOSTELS[hostel].plans.find((p) => p.floors.includes(floor))?.slots ?? [];
export const partName = (hostel: HostelCode, block: string) => HOSTELS[hostel].parts.find((p) => p.code === block)?.name ?? block;

/**
 * Door numbers in each building's own pattern: `B8-20` (zone, floor, room) and `3306` (block, floor, two digits).
 * The patterns come from single published examples, so staff can override any label.
 */
function labelOf(hostel: HostelCode, floor: number, slot: Slot): string {
  const n = Number(slot.slot.slice(1));
  if (slot.kind === 'CORRIDOR') return 'Corridor';
  if (slot.kind !== 'ROOM') return `${KIND_LABELS[slot.kind]} ${n}`;
  if (hostel === 'K18') return `${slot.block}${floor}-${two(n)}`;
  return `${HOSTELS.MEGA.parts.findIndex((p) => p.code === slot.block) + 1}${floor}${two(n)}`;
}

const toPlace = (hostel: HostelCode, floor: number, slot: Slot): Place => ({
  id: placeIdOf(hostel, floor, slot), hostelCode: hostel, block: slot.block, floor, kind: slot.kind, label: labelOf(hostel, floor, slot), beds: slot.beds,
});

export const PLACES: readonly Place[] = (Object.keys(HOSTELS) as HostelCode[]).flatMap((code) =>
  HOSTELS[code].plans.flatMap((plan) => plan.floors.flatMap((floor) => plan.slots.map((slot) => toPlace(code, floor, slot)))),
);
const byId = new Map(PLACES.map((p) => [p.id, p]));
export const findPlace = (id: string) => byId.get(id);

/** "Zone A, Floor 3": the most anyone else is told about a bedroom. */
export const areaLabel = (p: Pick<Place, 'hostelCode' | 'block' | 'floor'>) => `${partName(p.hostelCode, p.block)}, ${floorName(p.floor)}`;
export const fullLabel = (p: Pick<Place, 'hostelCode' | 'block' | 'floor'> & { kind: PlaceKind; label: string }) =>
  `${p.kind === 'ROOM' ? `Room ${p.label}` : p.label}, ${areaLabel(p)}`;
