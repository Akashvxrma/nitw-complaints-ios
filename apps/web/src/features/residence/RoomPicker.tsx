import type { HostelCode, Place, PlaceOption } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { AreaSelects, PlaceSelect } from '../../components/hostel-plan/PlaceSelects';
import { userMessage } from '../../lib/errors';
import { useRooms } from '../places/queries';

export type RoomChoice = { hostel: HostelCode; block?: string; floor?: number; placeId: string | null };
type Props = {
  value: RoomChoice; onChange: (next: RoomChoice) => void;
  /** The room they have now: shown, never offered. */
  current?: string | null;
  /** Hostels to choose between, when there is a choice. */
  hostels?: readonly HostelCode[];
};

export const isFull = (room: PlaceOption | undefined) => !!room && room.taken >= room.beds;
function bedsText(room: PlaceOption | undefined): string | undefined {
  if (!room) return undefined;
  if (!room.beds) return 'no beds';
  return isFull(room) ? 'full' : `${room.beds - room.taken} of ${room.beds} bed${room.beds === 1 ? '' : 's'} free`;
}

/** Part, floor, then room, for someone who moves. Rooms with no free bed cannot be picked. */
export function RoomPicker({ value, onChange, current, hostels = [] }: Props) {
  const { hostel, block, floor, placeId } = value;
  const rooms = useRooms(hostel, block, floor);
  const { byId } = rooms;
  const isRoom = (place: Place) => place.kind === 'ROOM' && !rooms.isClosed(place);
  const free = (place: Place) => place.kind === 'ROOM' && place.id !== current && byId.has(place.id) && !isFull(byId.get(place.id));
  const noteOf = (place: Place) => (place.id === current ? 'current room' : bedsText(byId.get(place.id)));
  const placed = block !== undefined && floor !== undefined;
  const pick = (id: string) => onChange({ ...value, placeId: id });

  return (
    <div className="picker-fields">
        {hostels.length > 1 && (
          <label>Hostel
            <select value={hostel} onChange={(e) => onChange({ hostel: e.target.value as HostelCode, placeId: null })}>
              {hostels.map((code) => <option key={code} value={code}>{HOSTELS[code].shortName}</option>)}
            </select>
          </label>
        )}
        <AreaSelects hostel={hostel} value={value} onChange={(where) => onChange({ hostel, ...where, placeId: null })} />
        {placed && rooms.isSuccess && <PlaceSelect hostel={hostel} block={block} floor={floor} value={placeId} onChange={pick} label="Room" labelOf={rooms.labelOf} noteOf={noteOf} canPick={isRoom} isOff={(p) => !free(p)} />}
        {placed && rooms.isLoading && <p className="hint" role="status">Looking up free beds…</p>}
        {rooms.error && <p className="problem" role="alert">{userMessage(rooms.error)} <button type="button" onClick={() => void rooms.refetch()}>Try again</button></p>}
    </div>
  );
}
