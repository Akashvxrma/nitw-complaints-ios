import type { HostelCode, PlaceOption } from '@complaints/shared';
import { areaLabel, HOSTELS, PLACES } from '@complaints/shared/hostels';
import { userMessage } from '../../lib/errors';
import { useRooms } from '../places/queries';
import { Choices } from './Choices';
import { isFull } from './RoomPicker';

type Props = { hostel: HostelCode; block: string; floor: number; value: string | null; /** Someone took the last bed of the room chosen before. */ taken: boolean; onPick: (placeId: string) => void; onBack: () => void };

/** Said only where it matters: an empty room needs no note on every door. */
const bedsLeft = (room: PlaceOption | undefined) => (!room?.taken && room?.beds ? undefined : isFull(room) ? 'Full' : room && `${room.beds - room.taken} bed${room.beds - room.taken === 1 ? '' : 's'} left`);

/** The doors of one floor, in the order of their numbers. */
export function RoomStep({ hostel, block, floor, value, taken, onPick, onBack }: Props) {
  const rooms = useRooms(hostel, block, floor);
  const doors = PLACES.filter((p) => p.kind === 'ROOM' && p.hostelCode === hostel && p.block === block && p.floor === floor && !rooms.isClosed(p))
    .map((p) => {
      const room = rooms.byId.get(p.id);
      return { value: p.id, label: rooms.labelOf(p), note: bedsLeft(room), disabled: !room || isFull(room) };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
  return (
    <Choices title="Which room?" size="small" value={value} onPick={onPick} onBack={onBack} options={rooms.isSuccess ? doors : []}
      lead={<>{areaLabel({ hostelCode: hostel, block, floor })}, {HOSTELS[hostel].shortName}. If a door number here is wrong, the hostel office can correct it.</>}>
      {taken && <p className="offline-note" role="alert">Someone took the last bed in that room just now. Check the number, or pick another.</p>}
      {rooms.isLoading && <p role="status">Looking up free beds…</p>}
      {rooms.error && <p className="problem" role="alert">{userMessage(rooms.error)} <button type="button" onClick={() => void rooms.refetch()}>Try again</button></p>}
    </Choices>
  );
}
