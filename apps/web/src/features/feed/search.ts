import { CATEGORIES, CATEGORY_LABELS, FEED_SORTS, floorName, HOSTEL_CODES, type Category, type FeedSort, type HostelCode } from '@complaints/shared';
import { HOSTELS, partName } from '@complaints/shared/hostels';

export type FeedState = 'open' | 'fixed' | 'all';
export type FeedSearch = { hostel?: HostelCode; block?: string; floor?: number; category?: Category; state?: FeedState; sort?: FeedSort };

const one = <T extends string>(value: unknown, of: readonly T[]) => (of as readonly unknown[]).includes(value) ? (value as T) : undefined;

/** Hand-typed addresses: keep only what exists. */
export function parseFeedSearch(search: Record<string, unknown>): FeedSearch {
  const floor = typeof search.floor === 'number' || (typeof search.floor === 'string' && search.floor) ? Number(search.floor) : NaN;
  return {
    hostel: one(search.hostel, HOSTEL_CODES),
    block: typeof search.block === 'string' && /^[A-Z]{1,2}$/.test(search.block) ? search.block : undefined,
    floor: Number.isInteger(floor) && floor >= 0 && floor < 20 ? floor : undefined,
    category: one(search.category, CATEGORIES),
    state: one(search.state, ['fixed', 'all'] as const),
    sort: one(search.sort, FEED_SORTS.filter((s) => s !== 'hot')),
  };
}

/** A part or a floor of one hostel need not exist in the other. */
export function fitHostel(search: FeedSearch, hostel: HostelCode): FeedSearch {
  const { parts, levels } = HOSTELS[hostel];
  return {
    ...search,
    block: parts.some((p) => p.code === search.block) ? search.block : undefined,
    floor: search.floor !== undefined && search.floor < levels ? search.floor : undefined,
  };
}

/** What the API is asked for: only the filters that are set. */
export function feedQuery(search: FeedSearch, hostel: HostelCode, cursor?: string) {
  const { block, floor, category, state = 'open', sort = 'hot' } = fitHostel(search, hostel);
  return {
    hostel, state, sort,
    ...(block ? { block } : {}),
    ...(floor !== undefined ? { floor } : {}),
    ...(category ? { category } : {}),
    ...(cursor ? { cursor } : {}),
  };
}
export const isFiltered = ({ block, floor, category, state }: FeedSearch) => !!block || floor !== undefined || !!category || !!state;
/** The filters in words, for when their fields are folded away. */
export const filterWords = ({ block, floor, category, state }: FeedSearch, hostel: HostelCode) => [
  block && partName(hostel, block), floor !== undefined && floorName(floor), category && CATEGORY_LABELS[category],
  state === 'fixed' ? 'fixed' : state === 'all' && 'fixed and not fixed',
].filter(Boolean).join(', ');
