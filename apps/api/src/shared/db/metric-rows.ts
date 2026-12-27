// The one definition of "an issue that counts" for statistics: not rejected, not merged away, and not archived
// without ever being fixed (duplicates, spam, bad locations).
import type { D1Database } from '@cloudflare/workers-types';
import type { HostelCode } from '@complaints/shared';
import { and, eq, isNotNull, isNull, ne, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { placeLabel } from './place-rows';
import { issues, placeOverrides, places } from './schema';

export const counted = and(
  ne(issues.moderationState, 'rejected'),
  isNull(issues.mergedIntoIssueId),
  or(ne(issues.status, 'Archived'), isNotNull(issues.resolvedAt)),
)!;

/** Private rows: `placeId` and `label` may be a bedroom. No author, reporter or free text but the title. */
export const findMetricRows = (db: D1Database, hostel: HostelCode) =>
  drizzle(db)
    .select({
      publicId: issues.publicId, title: issues.title, upvotes: issues.upvoteCount, moderationState: issues.moderationState,
      hostelCode: issues.hostelCode, block: issues.block, floor: issues.floor, kind: issues.placeKind, placeId: issues.placeId, label: placeLabel,
      category: issues.category, status: issues.status, createdAt: issues.createdAt, acknowledgedAt: issues.acknowledgedAt,
      resolvedAt: issues.resolvedAt, verifiedAt: issues.verifiedAt, reopenCount: issues.reopenCount, slaDueAt: issues.slaDueAt, slaPausedUntil: issues.slaPausedUntil,
    })
    .from(issues)
    .innerJoin(places, eq(issues.placeId, places.id))
    .leftJoin(placeOverrides, eq(placeOverrides.placeId, places.id))
    .where(and(counted, eq(issues.hostelCode, hostel)));
export type MetricRow = Awaited<ReturnType<typeof findMetricRows>>[number];
