// FR-11: "is it already reported?", before a report is filed.
import { DEDUPE, relatedCategories, type DuplicateCandidate, type DuplicatesQuery } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { mediaUrl } from '../../shared/media-url';
import { placeView } from '../../shared/place-view';
import { requireResident, type Viewer } from '../../shared/viewer';
import { upvotedAmong } from '../upvotes/service';
import { reportablePlace } from './reportable';
import { findDuplicateCandidates } from './repository';

const DAY_MS = 24 * 3600 * 1000;

/** Asking about a place needs the right to report there, so nobody can ask about someone else's bedroom. */
export async function findDuplicates(config: Config, viewer: Viewer, query: DuplicatesQuery, now = Date.now()): Promise<{ candidates: DuplicateCandidate[] }> {
  const user = requireResident(viewer);
  const place = await reportablePlace(config, user, query.placeId);
  const rows = await findDuplicateCandidates(config.DB, {
    categories: relatedCategories(query.category),
    resolvedSince: new Date(now - DEDUPE.resolvedWindowDays * DAY_MS),
    place,
  }).limit(DEDUPE.max);
  const votes = await upvotedAmong(config, user, rows.map((r) => r.id));
  const candidates = await Promise.all(
    rows.map(async (row) => ({
      publicId: row.publicId, title: row.title, category: row.place.category, status: row.status,
      match: row.place.placeId === place.id ? ('same_place' as const) : ('same_floor' as const),
      placeLabel: placeView(user, row.place).label, upvotes: row.upvotes, hasUpvoted: votes.has(row.id), createdAt: row.createdAt.getTime(),
      thumbnailUrl: row.primaryImageKey && row.moderationState === 'published' ? await mediaUrl(config, user.id, row.primaryImageKey) : null,
    })),
  );
  return { candidates };
}
