import type { HostelCode, ResidentRow } from '@complaints/shared';
import { areaLabel, findPlace } from '@complaints/shared/hostels';
import { useState } from 'react';
import { userMessage } from '../../lib/errors';
import { useSession } from '../../lib/session';
import { toast } from '../../lib/toast';
import { hostelsOf } from '../auth/roles';
import { useRooms } from '../places/queries';
import { RoomPicker, type RoomChoice } from '../residence/RoomPicker';
import { InlineConfirm } from './InlineConfirm';
import { useMoveResident } from './queries';

const NOTE_MIN = 5;
type Props = { resident: ResidentRow; hostel: HostelCode; onClose: () => void };

/** A staff move: any free room of the hostel, or out of it. It never uses up the resident's own change. */
export function MoveForm({ resident, hostel, onClose }: Props) {
  const move = useMoveResident(resident.userId);
  const home = resident.residence;
  const hostels = hostelsOf(useSession().user);
  const [choice, setChoice] = useState<RoomChoice>({ hostel, block: home?.block, floor: home?.floor, placeId: null });
  const [note, setNote] = useState('');
  const rooms = useRooms(choice.hostel, choice.block, choice.floor);
  const place = choice.placeId ? findPlace(choice.placeId) : undefined;
  const reason = note.trim();
  const missing = reason.length < NOTE_MIN ? `Say why, in at least ${NOTE_MIN} characters. The resident sees it.` : null;
  const save = async (placeId: string | null, done: string) => {
    await move.mutateAsync({ placeId, note: reason });
    toast(done);
    onClose();
  };
  const label = place && `${rooms.labelOf(place)}, ${areaLabel(place)}`;

  return (
    <form className="stack admin-move" aria-label={`Move ${resident.displayName}`} onSubmit={(e) => e.preventDefault()}>
      <RoomPicker value={choice} onChange={setChoice} current={home?.placeId} hostels={hostels} />
      <label>Why<input value={note} maxLength={300} placeholder="Swapped with a friend, room under repair" onChange={(e) => setNote(e.target.value)} /></label>
      {missing && <p className="hint">{missing}</p>}
      {move.error && <p className="problem" role="alert">{userMessage(move.error)}</p>}
      <div className="actions">
        <button type="button" className="primary" disabled={!place || missing !== null || move.isPending} onClick={() => place && void save(place.id, `${resident.displayName} moved to ${label}`).catch(() => undefined)}>
          {move.isPending ? 'Moving…' : place ? `Move to ${rooms.labelOf(place)}` : 'Choose a room first'}
        </button>
        {home && <InlineConfirm label="Move out of the hostel" confirm="Move out" disabled={missing !== null || move.isPending}
          question={`${resident.displayName} loses room ${home.roomLabel} and cannot use the app until you give them another. They cannot register again themselves.`} onConfirm={() => save(null, `${resident.displayName} moved out`)} />}
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
