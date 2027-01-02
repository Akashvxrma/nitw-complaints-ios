// What every list of complaints shares: which ones are visible, and the columns placeView needs.
import { and, isNull, ne, sql } from 'drizzle-orm';
import type { ComplaintPlace } from '../place-view';
import { placeLabel } from './place-rows';
import { issues } from './schema';

/** A flagged issue stays listed (FR-27 hides its media, not the complaint); rejected and merged ones do not. */
export const visible = and(ne(issues.moderationState, 'rejected'), isNull(issues.mergedIntoIssueId))!;

/** Literal on purpose: with bound values SQLite cannot use the partial index on open complaints. */
export const stillOpen = sql`${issues.status} NOT IN ('Resolved', 'Archived')`;

/** Private: spread into a select, then through `placeView`. Needs the join to places and place_overrides. */
export const complaintPlace = {
  hostelCode: issues.hostelCode, block: issues.block, floor: issues.floor, kind: issues.placeKind, placeId: issues.placeId,
  label: placeLabel, category: issues.category, creatorUserId: issues.creatorUserId,
} satisfies Record<keyof ComplaintPlace, unknown>;
