// The two buildings as rows (seeded from @complaints/shared/hostels), who lives where, and every move ever made.
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { HOSTEL_CODES, PLACE_KINDS, ROOM_SOURCES } from '@complaints/shared';
import { bool, createdAt, id, timestamp } from './columns';
import { users } from './users';

export const hostels = sqliteTable('hostels', {
  hostelCode: text('hostel_code', { enum: HOSTEL_CODES }).primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  levels: integer('levels').notNull(),
});

/** Bundled facts only. What staff corrected lives in place_overrides, so a re-seed never loses it. */
export const places = sqliteTable(
  'places',
  {
    id: text('id').primaryKey(),
    hostelCode: text('hostel_code', { enum: HOSTEL_CODES }).notNull().references(() => hostels.hostelCode),
    block: text('block').notNull(),
    floor: integer('floor').notNull(),
    kind: text('kind', { enum: PLACE_KINDS }).notNull(),
    label: text('label').notNull(),
    beds: integer('beds').notNull(),
  },
  (t) => [index('places_floor_idx').on(t.hostelCode, t.block, t.floor, t.kind)],
);

/** NULL label or beds: the bundled value stands. */
export const placeOverrides = sqliteTable('place_overrides', {
  placeId: text('place_id').primaryKey().references(() => places.id),
  label: text('label'),
  beds: integer('beds'),
  active: bool('active').notNull().default(true),
  updatedBy: text('updated_by').notNull().references(() => users.id),
  updatedAt: timestamp('updated_at').notNull(),
});

/** Where someone lives now: one row per person, written only in the same batch as its room_assignments row. */
export const residences = sqliteTable(
  'residences',
  {
    userId: text('user_id').primaryKey().references(() => users.id),
    placeId: text('place_id').notNull().references(() => places.id),
    since: timestamp('since').notNull(),
  },
  (t) => [index('residences_place_idx').on(t.placeId)],
);

/** The room rule, enforced here: append-only (triggers), one REGISTER and one SELF_CHANGE per person for ever. */
export const roomAssignments = sqliteTable(
  'room_assignments',
  {
    id: id(),
    userId: text('user_id').notNull().references(() => users.id),
    fromPlaceId: text('from_place_id').references(() => places.id),
    /** NULL: moved out by staff. */
    toPlaceId: text('to_place_id').references(() => places.id),
    source: text('source', { enum: ROOM_SOURCES }).notNull(),
    note: text('note'),
    actorUserId: text('actor_user_id').notNull().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('room_assignments_user_idx').on(t.userId, t.createdAt),
    uniqueIndex('room_assignments_register_uq').on(t.userId).where(sql`source = 'REGISTER'`),
    uniqueIndex('room_assignments_self_change_uq').on(t.userId).where(sql`source = 'SELF_CHANGE'`),
    check('room_assignments_shape', sql`(${t.source} = 'REGISTER' AND ${t.fromPlaceId} IS NULL AND ${t.toPlaceId} IS NOT NULL)
      OR (${t.source} = 'SELF_CHANGE' AND ${t.fromPlaceId} IS NOT NULL AND ${t.toPlaceId} IS NOT NULL)
      OR (${t.source} = 'STAFF_MOVE' AND ${t.note} IS NOT NULL AND (${t.fromPlaceId} IS NOT NULL OR ${t.toPlaceId} IS NOT NULL))`),
  ],
);
