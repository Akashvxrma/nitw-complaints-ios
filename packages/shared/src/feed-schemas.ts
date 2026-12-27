// The hostel feed, upvotes and the live state the 3D model is tinted with.
import { z } from 'zod';
import type { Category, HostelCode, IssueStatus, PlaceKind, Severity } from './constants';
import { HOSTEL_CODES, PLACE_KINDS } from './constants';
import type { Scorecard, WeekPoint } from './insight-schemas';
import { categorySchema } from './schemas';
import type { SlaProgress } from './sla';

export const FEED_SORTS = ['hot', 'new', 'top'] as const;
export type FeedSort = (typeof FEED_SORTS)[number];
export const FEED_PAGE = 20;
export const UPVOTE_LIMIT = { limit: 120, windowS: 3600 } as const;

export const feedQuerySchema = z.object({
  /** Residents always get their own hostel; naming the other one is a 403. */
  hostel: z.enum(HOSTEL_CODES).optional(),
  block: z.string().regex(/^[A-Z]{1,2}$/).optional(),
  floor: z.string().regex(/^\d{1,2}$/).transform(Number).optional(),
  category: categorySchema.optional(),
  kind: z.enum(PLACE_KINDS).optional(),
  state: z.enum(['open', 'fixed', 'all']).default('open'),
  sort: z.enum(FEED_SORTS).default('hot'),
  cursor: z.string().max(200).optional(),
});
export type FeedQuery = z.infer<typeof feedQuerySchema>;

/**
 * Where a report is, as this viewer may see it. For someone else's bedroom `exact` is false, `placeId` is null and
 * the label stops at block and floor: a room number would name the reporter, anonymous or not.
 */
export type PlaceView = { hostelCode: HostelCode; block: string; floor: number; kind: PlaceKind; label: string; placeId: string | null; exact: boolean };

export type FeedItem = {
  publicId: string;
  title: string;
  category: Category;
  severity: Severity;
  status: IssueStatus;
  place: PlaceView;
  authorDisplay: string;
  upvotes: number;
  hasUpvoted: boolean;
  isMine: boolean;
  detailCount: number;
  thumbnailUrl: string | null;
  createdAt: number;
  sla: SlaProgress | null;
};
export type FeedPage = { items: FeedItem[]; nextCursor: string | null };
export type UpvoteResult = { upvotes: number; hasUpvoted: boolean };

/** Hacker News style decay: votes matter, age wins in the end, severity gives a head start. */
export function hotScore(upvotes: number, severity: Severity, createdAt: number, now: number): number {
  const head = { low: 0, medium: 2, high: 6 }[severity];
  return (upvotes + head) / Math.pow(Math.max(now - createdAt, 0) / 3600_000 + 2, 1.4);
}

/** Open reports on the building. `places` never lists bedrooms; those only count towards their floor. */
export type HostelLive = {
  hostelCode: HostelCode;
  floors: { block: string; floor: number; open: number; overdue: number }[];
  places: { placeId: string; open: number; overdue: number }[];
};

export const hostelParamSchema = z.object({ hostel: z.enum(HOSTEL_CODES) });
export type PartScore = { key: string; label: string; total: number; open: number; overdue: number; medianResolveHours: number | null };
export type HostelMetrics = {
  hostelCode: HostelCode;
  generatedAt: number;
  residents: number;
  scorecard: Scorecard;
  weekly: WeekPoint[];
  byBlock: PartScore[];
  byFloor: PartScore[];
  byCategory: PartScore[];
  washrooms: PartScore[];
  mostWanted: { publicId: string; title: string; upvotes: number }[];
};
