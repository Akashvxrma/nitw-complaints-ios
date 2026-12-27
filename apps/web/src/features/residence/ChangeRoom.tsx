import { HOSTEL_CODES, type Residence } from '@complaints/shared';
import { findPlace } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { InlineConfirm } from '../admin/InlineConfirm';
import { useRooms } from '../places/queries';
import { useChangeRoom } from './queries';
import { RoomPicker, type RoomChoice } from './RoomPicker';

const REASON_MIN = 5;

/** The one change a resident may make alone, or who can make the next one. */
export function ChangeRoom({ home, open, onOpen }: { home: Residence; open: boolean; onOpen: (open: boolean) => void }) {
  if (home.selfChangesLeft < 1) {
    return <p>You have used your one room change. If you move again, <Link to="/directory">ask the warden</Link> to change it here.</p>;
  }
  if (!open) return <div className="stack change-room"><p>You can change your room yourself once. After that, only the warden can.</p><button type="button" onClick={() => onOpen(true)}>Change my room</button></div>;
  return <ChangeForm home={home} onClose={() => onOpen(false)} />;
}

function ChangeForm({ home, onClose }: { home: Residence; onClose: () => void }) {
  const change = useChangeRoom();
  const [choice, setChoice] = useState<RoomChoice>({ hostel: home.hostelCode, block: home.block, floor: home.floor, placeId: null });
  const [reason, setReason] = useState('');
  const rooms = useRooms(choice.hostel, choice.block, choice.floor);
  const place = choice.placeId ? findPlace(choice.placeId) : undefined;
  const text = reason.trim();
  const missing = !place ? 'Choose the room you moved to.' : text.length < REASON_MIN ? 'Say briefly why you moved.' : null;
  const save = async () => {
    if (!place) return;
    const { residence } = await change.mutateAsync({ placeId: place.id, reason: text });
    toast(`You now live in room ${residence.roomLabel}`);
    onClose();
  };
  return (
    <form className="panel" aria-label="Change my room" onSubmit={(e) => e.preventDefault()}>
      <h3>Where did you move?</h3>
      <RoomPicker value={choice} onChange={setChoice} current={home.placeId} hostels={HOSTEL_CODES} />
      <label>Why did you move?<input value={reason} maxLength={300} placeholder="Room change approved by the office" onChange={(e) => setReason(e.target.value)} /></label>
      {missing && <p className="hint" role="status">{missing}</p>}
      {change.error && <p className="problem" role="alert">{userMessage(change.error)}</p>}
      <div className="actions">
        <InlineConfirm className="primary" label={place ? `Move to ${rooms.labelOf(place)}` : 'Move'} confirm="Yes, use my one change" disabled={missing !== null || change.isPending}
          question={`Move from ${home.roomLabel} to ${place ? rooms.labelOf(place) : 'the new room'}? This is the one change you can make. After it, only the warden can move you.`} onConfirm={save} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
