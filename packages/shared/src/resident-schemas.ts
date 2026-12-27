// Registration and the room rule: register once, change it yourself once, then only a warden or admin can move you.
import { z } from 'zod';
import { HOSTEL_CODES, type HostelCode, type PlaceKind } from './constants';
import { placeIdSchema } from './hostel-types';

export const SELF_ROOM_CHANGES = 1;
export const ROOM_SOURCES = ['REGISTER', 'SELF_CHANGE', 'STAFF_MOVE'] as const;
export type RoomSource = (typeof ROOM_SOURCES)[number];

export const registerRoomSchema = z.strictObject({ placeId: placeIdSchema });
export const changeRoomSchema = z.strictObject({ placeId: placeIdSchema, reason: z.string().trim().min(5, 'Say briefly why').max(300) });
/** `placeId: null` moves the resident out. */
export const staffMoveSchema = z.strictObject({ placeId: placeIdSchema.nullable(), note: z.string().trim().min(5, 'Say briefly why').max(300) });

export type Residence = {
  placeId: string;
  hostelCode: HostelCode;
  block: string;
  floor: number;
  roomLabel: string;
  since: number;
  /** 1 after registering, 0 once used. */
  selfChangesLeft: number;
};

/** `active: false` marks a closed place; those are listed only for staff who can reopen them. */
export type PlaceOption = { id: string; block: string; floor: number; kind: PlaceKind; label: string; beds: number; taken: number; active?: boolean };
export type RoomMove = { fromLabel: string | null; toLabel: string | null; source: RoomSource; note: string | null; actorLabel: string; createdAt: number };
export type ResidentRow = { userId: string; displayName: string; residence: Residence | null; moves: RoomMove[] };

/** A door number or bed count that differs from the bundled registry. Null returns to the bundled value. */
export const placeOverrideSchema = z.strictObject({
  label: z.string().trim().min(1).max(40).nullable(),
  beds: z.number().int().min(0).max(6).nullable(),
  /** False closes the place: it cannot be registered or reported. */
  active: z.boolean().default(true),
});
export type PlaceOverrideInput = z.infer<typeof placeOverrideSchema>;

export const placeParamSchema = z.object({ placeId: placeIdSchema });
/** Rooms only, unless `all=true` asks for washrooms, coolers and the rest as well. */
export const roomsQuerySchema = z.object({
  block: z.string().regex(/^[A-Z]{1,2}$/).optional(),
  floor: z.string().regex(/^\d{1,2}$/).transform(Number).optional(),
  all: z.enum(['true', 'false']).optional(),
});
export type RoomsQuery = z.infer<typeof roomsQuerySchema>;

/** `q`: a display name, a door number, or a full NITW address (matched by its keyed hash, never stored or echoed). */
export const residentSearchSchema = z.object({ q: z.string().trim().min(2).max(120), hostel: z.enum(HOSTEL_CODES).optional() });
export type ResidentSearch = z.infer<typeof residentSearchSchema>;
