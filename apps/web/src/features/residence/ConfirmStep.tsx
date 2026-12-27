import { areaLabel, findPlace, HOSTELS } from '@complaints/shared/hostels';
import { userMessage } from '../../lib/errors';
import { useRooms } from '../places/queries';
import type { RoomChoice } from './RoomPicker';

type Props = { choice: RoomChoice; placeId: string; busy: boolean; error: unknown; onBack: () => void; onConfirm: () => void };

export function ConfirmStep({ choice, placeId, busy, error, onBack, onConfirm }: Props) {
  const rooms = useRooms(choice.hostel, choice.block, choice.floor);
  const place = findPlace(placeId);
  if (!place) return null;
  const others = rooms.byId.get(placeId)?.taken ?? 0;
  return (
    <>
      <h1 tabIndex={-1}>Is this your room?</h1>
      <div className="door-plate">
        <strong>{rooms.labelOf(place)}</strong>
        <span>{areaLabel(place)}, {HOSTELS[place.hostelCode].shortName}</span>
        {others > 0 && <span>{others === 1 ? '1 roommate has' : `${others} roommates have`} registered already</span>}
      </div>
      <div className="stack register-terms">
        <p><strong>Check it now.</strong> You can change your room yourself once. After that, only the warden can move you.</p>
        <p className="hint">Other residents never see your room number. The warden, the admin and the staff repairing something in your room do.</p>
      </div>
      {!!error && <p className="problem" role="alert">{userMessage(error)}</p>}
      <div className="register-foot">
        <button type="button" disabled={busy} onClick={onBack}>No, go back</button>
        <button type="button" className="primary" disabled={busy} onClick={onConfirm}>{busy ? 'Registering…' : `Yes, register ${rooms.labelOf(place)}`}</button>
      </div>
    </>
  );
}
