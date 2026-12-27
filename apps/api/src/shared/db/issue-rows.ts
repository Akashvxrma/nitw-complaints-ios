// What every list of complaints shares: which ones are visible, and the columns placeView needs.
import { and, isNull, ne } from 'drizzle-orm';
import type { ComplaintPlace } from '../place-view';
import { placeLabel } from './place-rows';
import { issues } from './schema';

/** A flagged issue stays listed (FR-27 hides its media, not the complaint); rejected and merged ones do not. */
export const visible = and(ne(issues.moderationState, 'rejected'), isNull(issues.mergedIntoIssueId))!;

/** Private: spread into a select, then through `placeView`. Needs the join to places and place_overrides. */
export const complaintPlace = {
  hostelCode: issues.hostelCode, block: issues.block, floor: issues.floor, kind: issues.placeKind, placeId: issues.placeId,
  label: placeLabel, category: issues.category, creatorUserId: issues.creatorUserId,
} satisfies Record<keyof ComplaintPlace, unknown>;
