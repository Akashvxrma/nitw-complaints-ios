// What each of the two views asks of the model: which file, how every node is painted, and what must be in frame.
import type { HostelCode, Place } from '@complaints/shared';
import { findPlace, HOSTELS, placeIdOf, planFor } from '@complaints/shared/hostels';
import { floorKey, heatOf, type Count } from '../hostel-plan/heat';
import type { Vec } from './framing';
import type { Mark } from './markers';
import type { Paint, Paints } from './model';

const two = (n: number) => String(n).padStart(2, '0');
const file = (hostel: HostelCode, name = '') => `/models/hostels/${hostel.toLowerCase()}${name}.glb`;
const upright = (points: readonly (readonly [number, number])[], heights: number[]): Vec[] =>
  points.flatMap(([x, north]) => heights.map((y): Vec => [x, y, -north]));

export const buildingFile = (hostel: HostelCode) => file(hostel);
export const planFile = (hostel: HostelCode, floor: number) => file(hostel, `-plan-${HOSTELS[hostel].plans.findIndex((p) => p.floors.includes(floor))}`);

export const bandName = (block: string, floor: number) => `band_${block}_${two(floor)}`;
export function bandAt(name: string): { block: string; floor: number } | null {
  const [, block, floor] = /^band_([A-Z]{1,2})_(\d{2})$/.exec(name) ?? [];
  return block && floor ? { block, floor: Number(floor) } : null;
}
const bands = (hostel: HostelCode) =>
  Array.from({ length: HOSTELS[hostel].levels }, (_, floor) => HOSTELS[hostel].parts.map(({ code }) => ({ block: code, floor, name: bandName(code, floor) }))).flat();

export function buildingPaints(hostel: HostelCode, floors: Map<string, Count>, floor?: number, block?: string): Paints {
  const paints: Paints = new Map(bands(hostel).map((b): [string, Paint] => {
    const away = (block && b.block !== block) || (floor !== undefined && b.floor !== floor);
    return [b.name, away ? 'faded' : heatOf(floors.get(floorKey(b.block, b.floor)))];
  }));
  // Glass, piers and roof step back with the other storeys, so the chosen one stands alone.
  return paints.set('shell', block || floor !== undefined ? 'faded' : 'plain');
}
export const buildingFrame = (hostel: HostelCode): Vec[] => {
  const { outline, levels, floorHeightM } = HOSTELS[hostel];
  return upright(outline, [0, levels * floorHeightM + 2]);
};

export const nodeOf = (place: Pick<Place, 'id' | 'block'>) => `${place.block}_${place.id.split('-').at(-1)}`;
export const isPlaceNode = (name: string) => /^[A-Z]{1,2}_[RWDLSCHMO]\d{1,3}$/.test(name);
export function placeOf(hostel: HostelCode, floor: number, node: string): Place | undefined {
  const [block = '', slot = ''] = node.split('_');
  return findPlace(placeIdOf(hostel, floor, { block, slot }));
}

type Look = { counts?: Map<string, Count>; selected?: string | null; mine?: string | null; block?: string; /** Rooms that cannot be chosen here step back. */ canPick?: (place: Place) => boolean };
export function planPaints(hostel: HostelCode, floor: number, { counts, selected, mine, block, canPick }: Look): Paints {
  return new Map(planFor(hostel, floor).map((slot): [string, Paint] => {
    const id = placeIdOf(hostel, floor, slot);
    const heat = heatOf(counts?.get(id));
    const paint: Paint = id === selected ? 'picked' : block && slot.block !== block ? 'faded' : heat !== 'clear' ? heat : id === mine ? 'mine' : canPick && slot.kind === 'ROOM' && !canPick(findPlace(id)!) ? 'faded' : 'plain';
    return [`${slot.block}_${slot.slot}`, paint];
  }));
}
/** A marker over every place that is painted for a reason. */
export function planMarks(hostel: HostelCode, floor: number, paints: Paints): Mark[] {
  return planFor(hostel, floor).flatMap(({ block, slot, poly }) => {
    const name = `${block}_${slot}`;
    const paint = paints.get(name);
    if (paint !== 'open' && paint !== 'late' && paint !== 'picked' && paint !== 'mine') return [];
    const mid = (axis: 0 | 1) => poly.reduce((sum, p) => sum + p[axis], 0) / poly.length;
    return [{ name, paint, at: [mid(0), 0, -mid(1)] }];
  });
}
export function planFrame(hostel: HostelCode, floor: number, block?: string): Vec[] {
  const own = planFor(hostel, floor).filter((s) => s.block === block).flatMap((s) => s.poly);
  return upright(own.length ? own : HOSTELS[hostel].outline, [0, 7.5]);
}
