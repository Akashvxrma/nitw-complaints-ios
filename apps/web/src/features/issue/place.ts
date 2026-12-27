import type { IssueDetail, PlaceView } from '@complaints/shared';
import { areaLabel } from '@complaints/shared/hostels';

/** The API's wording, plus the part and floor when the place is named exactly. */
export function placeText({ place }: Pick<IssueDetail, 'place'>): string {
  return withArea(place);
}
export function withArea(place: PlaceView): string {
  const area = areaLabel(place);
  if (!place.exact || place.label.includes(area)) return place.label;
  const named = place.kind === 'ROOM' && !place.label.startsWith('Room') ? `Room ${place.label}` : place.label;
  return `${named}, ${area}`;
}
export const times = (count: number) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`);
