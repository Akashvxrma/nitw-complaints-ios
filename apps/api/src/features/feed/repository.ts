import type { D1Database } from '@cloudflare/workers-types';
import type { FeedQuery, HostelCode } from '@complaints/shared';
import { and, desc, eq, inArray, ne, notInArray, sql, type SQL } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { complaintPlace, visible } from '../../shared/db/issue-rows';
import { issues, placeOverrides, places, users } from '../../shared/db/schema';
import type { FeedCursor } from './cursor';

/** `hotScore` from the shared package, in SQL so the database can order and page by it. A test holds the two together. */
const hot = (at: number) => sql`(${issues.upvoteCount} + CASE ${issues.severity} WHEN 'high' THEN 6 WHEN 'medium' THEN 2 ELSE 0 END)
  / pow(max(${at} - ${issues.createdAt}, 0) / 3600000.0 + 2, 1.4)`;

const STATES: Record<FeedQuery['state'], SQL> = {
  open: notInArray(issues.status, ['Resolved', 'Archived']),
  fixed: eq(issues.status, 'Resolved'),
  all: ne(issues.status, 'Archived'),
};

export function findFeed(db: D1Database, hostels: HostelCode[], query: FeedQuery, at: number, after: FeedCursor | null, limit: number) {
  const key = { hot: hot(at), new: sql`${issues.createdAt}`, top: sql`${issues.upvoteCount}` }[query.sort];
  // Equal keys fall back to newest first, then the public id, so the order is total and no item repeats or is skipped.
  const next = after ? sql`(${key}, ${issues.createdAt}, ${issues.publicId}) < (${after.key}, ${after.createdAt}, ${after.publicId})` : undefined;
  return drizzle(db)
    .select({
      id: issues.id, publicId: issues.publicId, title: issues.title, severity: issues.severity, status: issues.status, place: complaintPlace,
      isPseudonymous: issues.isPseudonymous, reporterHmac: issues.reporterHmac, authorName: users.displayName, upvotes: issues.upvoteCount,
      detailCount: issues.detailCount, primaryImageKey: issues.primaryImageKey, moderationState: issues.moderationState, createdAt: issues.createdAt,
      updatedAt: issues.updatedAt, resolvedAt: issues.resolvedAt, slaStartedAt: issues.slaStartedAt, slaDueAt: issues.slaDueAt,
      slaPausedUntil: issues.slaPausedUntil, escalationTier: issues.escalationTier, key: sql<number>`${key}`.as('key'),
    })
    .from(issues)
    .innerJoin(places, eq(issues.placeId, places.id))
    .leftJoin(placeOverrides, eq(placeOverrides.placeId, places.id))
    .leftJoin(users, eq(users.id, issues.creatorUserId))
    .where(
      and(
        visible,
        inArray(issues.hostelCode, hostels),
        STATES[query.state],
        query.block ? eq(issues.block, query.block) : undefined,
        query.floor !== undefined ? eq(issues.floor, query.floor) : undefined,
        query.category ? eq(issues.category, query.category) : undefined,
        query.kind ? eq(issues.placeKind, query.kind) : undefined,
        next,
      ),
    )
    .orderBy(desc(sql`key`), desc(issues.createdAt), desc(issues.publicId))
    .limit(limit);
}
export type FeedRow = Awaited<ReturnType<typeof findFeed>>[number];
