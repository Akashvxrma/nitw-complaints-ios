// The whole building as a stack of storeys seen from the south-west, worked out once per hostel.
import type { HostelCode } from '@complaints/shared';
import { HOSTELS, planFor } from '@complaints/shared/hostels';
import { blockAt, boxOf, pathOf, type Box, type Point } from './geometry';

const TURN = -0.42;
const TILT = 0.42;
/** Share of a storey's height that is wall; the rest is the gap that lets each floor read on its own. */
const WALL = 0.72;
/** Taller than life, so that a storey is thick enough to see and to hit. */
const STRETCH = { K18: 2.1, MEGA: 2.2 } as const satisfies Record<HostelCode, number>;

const [sin, cos] = [Math.sin(TURN), Math.cos(TURN)];
/** Metres east, north and up, to the drawing. */
const project = ([x, y]: Point, up: number): Point => [x * cos - y * sin, -(x * sin + y * cos) * TILT - up];

export type StackPart = { block: string; walls: string; roof: string };
export type StackFloor = { floor: number; base: string; parts: StackPart[] };
export type Stack = { box: Box; floors: StackFloor[]; rise: number };

function build(hostel: HostelCode): Stack {
  const layout = HOSTELS[hostel];
  const rise = layout.floorHeightM * STRETCH[hostel];
  const wall = rise * WALL;
  const rings = [layout.outline, ...layout.courtyards];
  const floors = Array.from({ length: layout.levels }, (_, floor): StackFloor => {
    const slots = planFor(hostel, floor);
    const base = floor * rise;
    const walls = new Map<string, string[]>();
    for (const ring of rings) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length]!;
        const block = blockAt(slots, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        const face = pathOf([project(a, base), project(b, base), project(b, base + wall), project(a, base + wall)]);
        walls.set(block, [...(walls.get(block) ?? []), face]);
      });
    }
    return {
      floor,
      base: rings.map((ring) => pathOf(ring.map((p) => project(p, base + wall)))).join(''),
      parts: layout.parts.map(({ code }) => ({
        block: code,
        walls: walls.get(code)?.join('') ?? '',
        roof: slots.filter((s) => s.block === code).map((s) => pathOf(s.poly.map((p) => project(p, base + wall)))).join(''),
      })),
    };
  });
  const corners = layout.outline.flatMap((p) => [project(p, 0), project(p, layout.levels * rise)]);
  return { box: boxOf(corners, 3), floors, rise };
}

const built = new Map<HostelCode, Stack>();
export function stackOf(hostel: HostelCode): Stack {
  const stack = built.get(hostel) ?? build(hostel);
  built.set(hostel, stack);
  return stack;
}
