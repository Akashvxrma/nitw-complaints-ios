import { FEED_PAGE, type FeedItem, type FeedPage, type FeedQuery } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { authorDisplay, reporterHmac } from '../../shared/escrow';
import { isCreator } from '../../shared/issue-policy';
import { mediaUrl } from '../../shared/media-url';
import { placeView } from '../../shared/place-view';
import { slaOf } from '../../shared/sla-view';
import { requireHostel, requireHostels, type Viewer } from '../../shared/viewer';
import { upvotedAmong } from '../upvotes/service';
import { decodeCursor, encodeCursor } from './cursor';
import { findFeed, type FeedRow } from './repository';

export async function getFeed(config: Config, user: Viewer, query: FeedQuery, now = Date.now()): Promise<FeedPage> {
  if (query.hostel) requireHostel(user, query.hostel);
  const hostels = query.hostel ? [query.hostel] : requireHostels(user);
  const after = query.cursor ? decodeCursor(query.cursor, query.sort) : null;
  const at = after?.at ?? now;
  const rows = await findFeed(config.DB, hostels, query, at, after, FEED_PAGE + 1);
  const page = rows.slice(0, FEED_PAGE);
  const [votes, mine] = await Promise.all([upvotedAmong(config, user, page.map((r) => r.id)), reporterHmac(user.id, config.ESCROW_ENCRYPTION_KEY)]);

  const item = async (row: FeedRow): Promise<FeedItem> => ({
    publicId: row.publicId, title: row.title, category: row.place.category, severity: row.severity, status: row.status, place: placeView(user, row.place),
    authorDisplay: authorDisplay(row, row.authorName), upvotes: row.upvotes, hasUpvoted: votes.has(row.id),
    isMine: isCreator({ creatorUserId: row.place.creatorUserId, reporterHmac: row.reporterHmac }, user.id, mine), detailCount: row.detailCount,
    // A flagged issue stays listed, but its photo waits for a moderator.
    thumbnailUrl: row.primaryImageKey && row.moderationState === 'published' ? await mediaUrl(config, user.id, row.primaryImageKey) : null,
    createdAt: row.createdAt.getTime(), sla: slaOf(row, now),
  });
  const last = page.at(-1);
  const nextCursor = last && rows.length > FEED_PAGE
    ? encodeCursor({ sort: query.sort, at, key: last.key, createdAt: last.createdAt.getTime(), publicId: last.publicId })
    : null;
  return { items: await Promise.all(page.map(item)), nextCursor };
}
