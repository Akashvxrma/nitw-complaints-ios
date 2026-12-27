// The hostel registry: one JSON per building drives the database seed, the pickers, the 3D view and the Blender build.
import { z } from 'zod';
import { HOSTEL_CODES, PLACE_KINDS, type HostelCode, type PlaceKind } from './constants';

/** One letter per kind inside a place id, e.g. `K18-A-03-R12`. Ids are permanent; labels can be corrected. */
export const KIND_LETTER = {
  ROOM: 'R', WASHROOM: 'W', WATER_POINT: 'D', LIFT: 'L', STAIRS: 'S', CORRIDOR: 'C', COMMON: 'H', MESS: 'M', OFFICE: 'O',
} as const satisfies Record<PlaceKind, string>;

export const KIND_LABELS: Record<PlaceKind, string> = {
  ROOM: 'Room', WASHROOM: 'Washroom', WATER_POINT: 'Water cooler', LIFT: 'Lift', STAIRS: 'Stairs', CORRIDOR: 'Corridor',
  COMMON: 'Common area', MESS: 'Mess', OFFICE: 'Office',
};

export const PLACE_ID_PATTERN = /^(MEGA|K18)-[A-Z]{1,2}-\d{2}-[RWDLSCHMO]\d{1,3}$/;
export const placeIdSchema = z.string().regex(PLACE_ID_PATTERN, 'Unknown place');

const point = z.tuple([z.number(), z.number()]);
const ring = z.array(point).min(3);
/** How well a figure is known. The UI and the docs must not present `assumed` as fact. */
export const confidenceSchema = z.enum(['confirmed', 'reported', 'assumed']);

export const slotSchema = z.strictObject({
  /** `R12`: unique within a block and floor. */
  slot: z.string().regex(/^[RWDLSCHMO]\d{1,3}$/),
  block: z.string().regex(/^[A-Z]{1,2}$/),
  kind: z.enum(PLACE_KINDS),
  beds: z.number().int().min(0).max(6),
  /** Metres from the footprint centre: x east, y north. */
  poly: ring,
});

export const hostelLayoutSchema = z.strictObject({
  code: z.enum(HOSTEL_CODES),
  name: z.string(),
  shortName: z.string(),
  levels: z.number().int().positive(),
  floorHeightM: z.number().positive(),
  /** What this building calls its parts: "Block" or "Zone". */
  partWord: z.string(),
  parts: z.array(z.strictObject({ code: z.string(), name: z.string(), centre: point })),
  outline: ring,
  courtyards: z.array(ring),
  plans: z.array(z.strictObject({ floors: z.array(z.number().int().min(0)).min(1), slots: z.array(slotSchema) })),
  facts: z.array(z.strictObject({ fact: z.string(), value: z.string(), confidence: confidenceSchema, source: z.string() })),
});

export type HostelLayout = z.infer<typeof hostelLayoutSchema>;
export type Slot = z.infer<typeof slotSchema>;

export type Place = { id: string; hostelCode: HostelCode; block: string; floor: number; kind: PlaceKind; label: string; beds: number };

export const floorName = (floor: number) => (floor === 0 ? 'Ground floor' : `Floor ${floor}`);
