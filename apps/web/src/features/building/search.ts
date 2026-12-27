import { placeIdSchema, type HostelCode } from '@complaints/shared';
import { findPlace } from '@complaints/shared/hostels';
import { parseFeedSearch } from '../feed/search';

export type BuildingSearch = { hostel?: HostelCode; block?: string; floor?: number; place?: string };

/** `?place=` alone is enough: its floor and part follow from it. */
export function parseBuildingSearch(search: Record<string, unknown>): BuildingSearch {
  const id = placeIdSchema.safeParse(search.place);
  const place = id.success ? findPlace(id.data) : undefined;
  if (place) return { hostel: place.hostelCode, block: place.block, floor: place.floor, place: place.id };
  const { hostel, block, floor } = parseFeedSearch(search);
  return { hostel, block, floor };
}
