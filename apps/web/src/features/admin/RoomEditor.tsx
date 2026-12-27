import type { HostelCode, Place, PlaceOption } from '@complaints/shared';
import { areaLabel, findPlace } from '@complaints/shared/hostels';
import { useState, type FormEvent } from 'react';
import { AreaSelects, PlaceSelect, type Where } from '../../components/hostel-plan/PlaceSelects';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { useRooms } from '../places/queries';
import { useSaveOverride } from './queries';

/** Door numbers and beds were worked out from published examples, so the office corrects them here. */
export function RoomEditor({ hostel }: { hostel: HostelCode }) {
  const [where, setWhere] = useState<Where>({});
  const [placeId, setPlaceId] = useState<string | null>(null);
  const { block, floor } = where;
  const rooms = useRooms(hostel, block, floor);
  const place = placeId ? findPlace(placeId) : undefined;
  return (
    <section className="panel" aria-labelledby="rooms-title">
      <h2 id="rooms-title">Correct a room or place</h2>
      <p className="hint">Numbers and beds follow the published pattern of each building. If a door says something else, change it here.</p>
      <div className="admin-fields">
        <AreaSelects hostel={hostel} value={where} onChange={(next) => { setWhere(next); setPlaceId(null); }} />
        {block && floor !== undefined && <PlaceSelect hostel={hostel} block={block} floor={floor} value={placeId} onChange={setPlaceId} canPick={() => true} labelOf={rooms.labelOf} noteOf={(p) => (rooms.isClosed(p) ? 'closed' : undefined)} label="Room or place" />}
      </div>
      {place && !rooms.isLoading && <PlaceForm key={place.id} place={place} now={rooms.byId.get(place.id)} closed={rooms.isClosed(place)} />}
    </section>
  );
}

function PlaceForm({ place, now, closed }: { place: Place; now: PlaceOption | undefined; closed: boolean }) {
  const save = useSaveOverride(place.id);
  const [label, setLabel] = useState(now?.label ?? place.label);
  const [beds, setBeds] = useState(String(now?.beds ?? place.beds));
  const [active, setActive] = useState(!closed);
  const room = place.kind === 'ROOM';
  const taken = now?.taken ?? 0;
  const problem = !label.trim() ? 'Give it a name or number.' : room && Number(beds) < taken ? `${taken} ${taken === 1 ? 'person lives' : 'people live'} here, so it needs at least ${taken} beds.` : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (problem) return;
    // Null goes back to the pattern, so a later correction of the pattern reaches this door too.
    const text = label.trim();
    save.mutateAsync({ label: text === place.label ? null : text, beds: !room || Number(beds) === place.beds ? null : Number(beds), active })
      .then(() => toast(`${room ? 'Room ' : ''}${text} saved`), () => undefined); // the failure shows below
  };
  return (
    <form className="stack" aria-label={`Correct ${place.label}`} onSubmit={submit}>
      <p className="hint">{areaLabel(place)}. {room ? `${taken} living here. ` : ''}The pattern gives it the {room ? 'number' : 'name'} {place.label}.</p>
      <div className="admin-fields">
        <label>{room ? 'Number on the door' : 'Name'}<input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} /></label>
        {room && <label>Beds<input type="number" min={0} max={6} value={beds} onChange={(e) => setBeds(e.target.value)} /></label>}
      </div>
      <label className="check"><input type="checkbox" checked={!active} onChange={(e) => setActive(!e.target.checked)} />Closed: nobody can register it or report it</label>
      {problem && <p className="problem" role="status">{problem}</p>}
      {save.error && <p className="problem" role="alert">{userMessage(save.error)}</p>}
      <button type="submit" className="primary admin-start" disabled={save.isPending || problem !== null}>{save.isPending ? 'Saving…' : 'Save'}</button>
    </form>
  );
}
