// Where a resident may file: shared places of their own hostel, and their own bedroom.
import { ConflictError, ForbiddenError, ValidationError } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { findPlaceNow, type PlaceRow } from '../../shared/db/place-rows';
import type { Resident } from '../../shared/viewer';

export async function reportablePlace(config: Config, user: Resident, placeId: string, isPseudonymous = false): Promise<PlaceRow> {
  const place = await findPlaceNow(config.DB, placeId);
  if (!place) throw new ValidationError('Pick a place in your hostel', [{ path: 'placeId', message: 'Unknown place' }]);
  if (place.hostelCode !== user.home.hostelCode) throw new ForbiddenError('You can only report in your own hostel');
  if (place.kind === 'ROOM') {
    if (place.id !== user.home.placeId) throw new ForbiddenError('You can only report your own room');
    if (isPseudonymous) {
      throw new ValidationError('A complaint about your room cannot be anonymous: the room gives you away', [{ path: 'isPseudonymous', message: 'Not for a bedroom' }]);
    }
  }
  if (!place.active) throw new ConflictError('This place is closed, so it takes no new complaints');
  return place;
}
