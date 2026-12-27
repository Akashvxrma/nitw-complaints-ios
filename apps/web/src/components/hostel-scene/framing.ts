// Where the camera must stand so that the model fills its box. Plain numbers, no three.js: y is up, x east, z south.
export type Vec = [x: number, y: number, z: number];
export type View = { width: number; height: number; fov: number };
export type Angle = { azimuth: number; polar: number };
/** Pixels to keep clear on each side of a point: a pin needs room above for its head. */
export type Clear = { top: number; right: number; bottom: number; left: number };
export type Cloud = { points: Vec[]; clear: Clear };

/** Seen from the south-west, so a wall in sun and a wall in shade both show. */
const LIKED_AZIMUTH = -0.38;
const AZIMUTHS = Array.from({ length: 13 }, (_, i) => ((i - 6) * 7.5 * Math.PI) / 180);
const POLARS = [0.6, 0.68, 0.76, 0.84, 0.92, 1];
const NEAR_ENOUGH = 1.04;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The camera nearest to the model that still shows every point. Exact: each side of the view gives one linear limit. */
export function place(clouds: Cloud[], { azimuth, polar }: Angle, view: View): { position: Vec; target: Vec; distance: number } {
  const [st, ct, sp, cp] = [Math.sin(azimuth), Math.cos(azimuth), Math.sin(polar), Math.cos(polar)];
  const back: Vec = [sp * st, cp, sp * ct];
  const right: Vec = [ct, 0, -st];
  const up: Vec = [-cp * st, sp, -cp * ct];
  const tall = Math.tan((view.fov * Math.PI) / 360);
  const wide = (tall * view.width) / view.height;

  type Limit = { most: number; slope: number };
  const sides: Record<keyof Clear, Limit[]> = { top: [], right: [], bottom: [], left: [] };
  for (const { points, clear } of clouds) {
    if (!points.length) continue;
    const slope = {
      top: tall * (1 - (2 * clear.top) / view.height), bottom: tall * (1 - (2 * clear.bottom) / view.height),
      right: wide * (1 - (2 * clear.right) / view.width), left: wide * (1 - (2 * clear.left) / view.width),
    };
    const most = { top: -Infinity, right: -Infinity, bottom: -Infinity, left: -Infinity };
    for (const p of points) {
      const [x, y, z] = [dot(p, right), dot(p, up), dot(p, back)];
      most.right = Math.max(most.right, x + slope.right * z);
      most.left = Math.max(most.left, -x + slope.left * z);
      most.top = Math.max(most.top, y + slope.top * z);
      most.bottom = Math.max(most.bottom, -y + slope.bottom * z);
    }
    for (const side of Object.keys(sides) as (keyof Clear)[]) sides[side].push({ most: most[side], slope: slope[side] });
  }
  const reach = (a: Limit[], b: Limit[]) => Math.max(...a.flatMap((p) => b.map((q) => (p.most + q.most) / (p.slope + q.slope))));
  const distance = Math.max(reach(sides.right, sides.left), reach(sides.top, sides.bottom));
  // The side with room to spare is centred in it.
  const between = (a: Limit[], b: Limit[]) =>
    (Math.max(...a.map((l) => l.most - l.slope * distance)) + Math.min(...b.map((l) => l.slope * distance - l.most))) / 2;
  const [x, y] = [between(sides.right, sides.left), between(sides.top, sides.bottom)];
  const position = [0, 1, 2].map((i) => right[i]! * x + up[i]! * y + back[i]! * distance) as Vec;
  // The camera turns about the ground in the middle of the view.
  const toGround = position[1] / back[1];
  const target = position.map((n, i) => n - back[i]! * toGround) as Vec;
  return { position, target: [target[0], 0, target[2]], distance: toGround };
}

/** The angle that fills this box best: a tall box looks further down, a wide one looks across. North stays roughly up. */
export function bestAngle(clouds: Cloud[], view: View): Angle {
  const tried = POLARS.flatMap((polar) => AZIMUTHS.map((azimuth) => {
    return { azimuth, polar, far: place(clouds, { azimuth, polar }, view).distance };
  }));
  const nearest = Math.min(...tried.map((t) => t.far));
  const good = tried.filter((t) => t.far <= nearest * NEAR_ENOUGH);
  good.sort((a, b) => a.polar - b.polar || Math.abs(a.azimuth - LIKED_AZIMUTH) - Math.abs(b.azimuth - LIKED_AZIMUTH));
  const { azimuth, polar } = good[0]!;
  return { azimuth, polar };
}
