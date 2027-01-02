// The one way a place reaches a response, a notification or an email.
import type { HostelCode, PlaceKind, PlaceView } from '@complaints/shared';
import { areaLabel, fullLabel } from '@complaints/shared/hostels';
import { inStaffScope, type Viewer } from './viewer';

/** A place as a complaint holds it. `label` is the door as corrected by staff. */
export type ComplaintPlace = {
  hostelCode: HostelCode; block: string; floor: number; kind: PlaceKind; placeId: string; label: string;
  category: string; creatorUserId: string | null;
};

/** Shared places are exact for everyone. A bedroom is exact only for its reporter, whoever lives there now, and staff in scope. */
const seesDoor = (viewer: Viewer, p: ComplaintPlace) =>
  p.kind !== 'ROOM' ||
  (p.creatorUserId !== null && p.creatorUserId === viewer.id) ||
  (viewer.role === 'STUDENT' && viewer.home?.placeId === p.placeId) ||
  inStaffScope(viewer, p.hostelCode, p.category);

export function placeView(viewer: Viewer, place: ComplaintPlace): PlaceView {
  const { hostelCode, block, floor, kind } = place;
  const exact = seesDoor(viewer, place);
  return { hostelCode, block, floor, kind, label: exact ? fullLabel(place) : areaLabel(place), placeId: exact ? place.placeId : null, exact };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Door numbers in each building's pattern, with the separators people type: `B8-20`, `b8 20`, `B820`; `3306`. */
const DOORS: Record<HostelCode, string> = { K18: '\\b[AB](?:[\\s-]?\\d-\\d{2}|-?\\d\\s?\\d{2})\\b', MEGA: '\\b[1-3][0-6]\\d{2}\\b' };
const NAMED_ROOM = '\\b(?:room|rm)\\s*(?:no\\.?|number|num|#)?\\s*[:#-]?\\s*(?:[a-z][\\s-]?)?\\d[\\w-]*\\d\\b';
export const MASKED_ROOM = '[room]';

/** The reporter's own door, matched more widely than others': `B 820`, `B/8/20`, and without its block `820`, `8-20`. */
function ownDoor(label: string): string {
  const door = /^([A-Z])(\d)-(\d{2})$/i.exec(label);
  if (door) return `(?:${door[1]}[\\s/_.-]*)?${door[2]}[/_.-]?${door[3]}|${door[1]}[\\s/_.-]*${door[2]}[\\s/_.-]*${door[3]}`;
  return escapeRe(label).replace(/[-\s]+/g, '[\\s-]?');
}

/**
 * Free text on a bedroom complaint is shown to the whole hostel, and people type their door number into it. Every text
 * stored with such a complaint passes through here; staff still see the exact door from the place itself.
 */
export function maskRoom(text: string, place: { hostelCode: HostelCode; kind: PlaceKind; label: string }): string {
  if (place.kind !== 'ROOM') return text;
  const own = ownDoor(place.label);
  return text.replace(new RegExp(`${NAMED_ROOM}|(?<![\\w-])(?:${own})(?![\\w-])|${DOORS[place.hostelCode]}`, 'gi'), MASKED_ROOM);
}
