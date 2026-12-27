// Where a resident may report, and what a bedroom means for privacy. The API enforces both; the pages only explain them.
import type { Place, Residence } from '@complaints/shared';
import { areaLabel, findPlace, fullLabel, HOSTELS } from '@complaints/shared/hostels';

type Home = Pick<Residence, 'placeId' | 'hostelCode'>;

export const isBedroom = (place: Pick<Place, 'kind'> | undefined) => place?.kind === 'ROOM';
export const isShared = (place: Pick<Place, 'kind'>) => place.kind !== 'ROOM';

/** Any shared place of one's own hostel, and one's own room. Never someone else's. */
export const canReportAt = (place: Place, home: Home | null) => !!home && place.hostelCode === home.hostelCode && (isShared(place) || place.id === home.placeId);

/** Why not, for a place someone chose or scanned. */
export function refusal(placeId: string, home: Home): string | null {
  const place = findPlace(placeId);
  if (!place) return 'That tag does not name a place in either hostel. Choose the place yourself.';
  if (place.hostelCode !== home.hostelCode) return `That tag is in ${HOSTELS[place.hostelCode].shortName}. You can report only in your own hostel.`;
  return canReportAt(place, home) ? null : 'That is someone else’s room. Its resident has to report it.';
}

/** For everyone else, a bedroom stops at its part and floor: the number would name who lives there. */
export const publicLabel = (place: Place) => (isBedroom(place) ? areaLabel(place) : fullLabel(place));
