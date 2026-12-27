// Plain geometry for the two drawings of a hostel. Registry metres: x east, y north. SVG: y down.
import type { HostelCode, Slot } from '@complaints/shared';
import { HOSTELS, planFor } from '@complaints/shared/hostels';

export type Point = readonly [x: number, y: number];
export type Box = { x: number; y: number; width: number; height: number };

const n = (value: number) => Math.round(value * 100) / 100;
export const pathOf = (ring: readonly Point[]) => `M${ring.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
export const flat = ([x, y]: Point): Point => [x, -y];

export function centreOf(ring: readonly Point[]): Point {
  const sum = ring.reduce<[number, number]>(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
  return [sum[0] / ring.length, sum[1] / ring.length];
}

export function boxOf(points: readonly Point[], pad = 0): Box {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  return { x, y, width: Math.max(...xs) + pad - x, height: Math.max(...ys) + pad - y };
}
export const viewBoxOf = ({ x, y, width, height }: Box) => [x, y, width, height].map(n).join(' ');

/** The whole storey, or only one part of it, which is what makes a room big enough to hit on a phone. */
export function floorBox(hostel: HostelCode, floor: number, block?: string): Box {
  const slots = planFor(hostel, floor).filter((slot) => slot.block === block);
  const points = slots.length ? slots.flatMap((slot) => slot.poly) : HOSTELS[hostel].outline;
  return boxOf(points.map(flat), 2);
}

export type Direction = 'up' | 'down' | 'left' | 'right';
export type Spot = { id: string; at: Point };

/** The spot an arrow key moves to: the nearest one that way, preferring straight ahead over off to the side. */
export function nextSpot(spots: readonly Spot[], from: string, direction: Direction): string {
  const start = spots.find((s) => s.id === from);
  if (!start) return spots[0]?.id ?? from;
  const [ax, ay] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[direction] as [number, number];
  let best = from;
  let least = Infinity;
  for (const { id, at } of spots) {
    const [dx, dy] = [at[0] - start.at[0], at[1] - start.at[1]];
    const ahead = dx * ax + dy * ay;
    if (id === from || ahead < 0.1) continue;
    const cost = ahead + 2 * Math.abs(dx * ay - dy * ax);
    if (cost < least) [least, best] = [cost, id];
  }
  return best;
}

/** The spot under a finger: the nearest within reach, since a room can be drawn smaller than a fingertip. */
export function nearestSpot(spots: readonly Spot[], [x, y]: Point, reach: number): string | null {
  let best: string | null = null;
  let least = reach;
  for (const { id, at } of spots) {
    const away = Math.hypot(at[0] - x, at[1] - y);
    if (away < least) [least, best] = [away, id];
  }
  return best;
}

/** Which part of the building a point on its outline belongs to: the part of the nearest room. */
export function blockAt(slots: readonly Slot[], point: Point): string {
  let best = '';
  let least = Infinity;
  for (const slot of slots) {
    const [x, y] = centreOf(slot.poly);
    const away = Math.hypot(x - point[0], y - point[1]);
    if (away < least) [least, best] = [away, slot.block];
  }
  return best;
}
