import type { D1Database } from '@cloudflare/workers-types';
import type { Category } from '@complaints/shared';
import { and, desc, eq, gte, inArray, ne, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { complaintPlace, visible } from '../../shared/db/issue-rows';
import { issues, placeOverrides, places } from '../../shared/db/schema';

type CandidateFilter = {
  categories: Category[];
  resolvedSince: Date;
  place: { id: string; hostelCode: 'MEGA' | 'K18'; block: string; floor: number };
};

/** FR-11: same (or linked) category, active or resolved recently, in the same place or on the same floor. Other bedrooms never. */
export function findDuplicateCandidates(db: D1Database, { categories, resolvedSince, place }: CandidateFilter) {
  return drizzle(db)
    .select({
      id: issues.id, publicId: issues.publicId, title: issues.title, status: issues.status, upvotes: issues.upvoteCount,
      createdAt: issues.createdAt, primaryImageKey: issues.primaryImageKey, moderationState: issues.moderationState, place: complaintPlace,
    })
    .from(issues)
    .innerJoin(places, eq(issues.placeId, places.id))
    .leftJoin(placeOverrides, eq(placeOverrides.placeId, places.id))
    .where(
      and(
        visible,
        eq(issues.hostelCode, place.hostelCode),
        eq(issues.block, place.block),
        eq(issues.floor, place.floor),
        inArray(issues.category, categories),
        or(eq(issues.placeId, place.id), ne(issues.placeKind, 'ROOM')),
        ne(issues.status, 'Archived'),
        or(ne(issues.status, 'Resolved'), gte(issues.resolvedAt, resolvedSince)),
      ),
    )
    .orderBy(desc(eq(issues.placeId, place.id)), desc(issues.upvoteCount), desc(issues.createdAt));
}
