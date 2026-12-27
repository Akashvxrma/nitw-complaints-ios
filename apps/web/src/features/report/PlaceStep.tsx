import { SPOT_MAX, type Place, type Residence } from '@complaints/shared';
import { areaLabel, findPlace } from '@complaints/shared/hostels';
import { DoorOpen, Users } from 'lucide-react';
import { useState } from 'react';
import { useRooms } from '../places/queries';
import { canReportAt } from '../places/rules';
import { placeIssue, type Form } from './form';
import { PlanFold } from './PlanFold';
import { SharedPlace, type SharedChoice } from './SharedPlace';
import { FieldError, StepFoot } from './StepFoot';

type Props = { form: Form; home: Residence; notice: string | null; set: (patch: Partial<Form>) => void; onBack: () => void; onNext: () => void };

const SPOT_HINT: Partial<Record<Place['kind'], string>> = {
  WASHROOM: 'Third cubicle, left basin', WATER_POINT: 'The tap on the right', LIFT: 'Buttons inside, or the doors', ROOM: 'The fan over the window bed',
};
const sharedAt = (place: Place): SharedChoice => ({ kind: place.kind === 'ROOM' ? null : place.kind, block: place.block, floor: place.floor });

/** Step 2: one's own room, or a shared place from short lists. The plan is there for whoever prefers it. */
export function PlaceStep({ form, home, notice, set, onBack, onNext }: Props) {
  const hostel = home.hostelCode;
  const chosen = form.placeId ? findPlace(form.placeId) : undefined;
  const mine = form.placeId === home.placeId;
  const [shared, setShared] = useState(chosen !== undefined && !mine);
  const [where, setWhere] = useState<SharedChoice>(chosen && !mine ? sharedAt(chosen) : { kind: null, block: home.block, floor: home.floor });
  const [tried, setTried] = useState(false);
  const rooms = useRooms(hostel, where.block, where.floor);
  const closed = shared && chosen !== undefined && rooms.isClosed(chosen);
  const problem = closed ? 'The hostel office has closed this place. Choose another.' : placeIssue(form)?.message;

  return (
    <>
      <div className="report-fields">
        <h1 tabIndex={-1}>Where is it?</h1>
        {notice && <p className="offline-note" role="status">{notice}</p>}
        <div className="where-choices">
          <button type="button" className="choice my-room-choice" aria-pressed={mine} onClick={() => {
            setShared(false);
            set({ placeId: home.placeId });
          }}>
            <DoorOpen size={24} className="choice-icon" aria-hidden="true" /><span><strong>My room</strong><small>{home.roomLabel}, {areaLabel(home)}</small></span>
          </button>
          <button type="button" className="choice my-room-choice" aria-pressed={shared} onClick={() => {
            setShared(true);
            if (mine) set({ placeId: null });
          }}>
            <Users size={24} className="choice-icon" aria-hidden="true" /><span><strong>A shared place</strong><small>Washroom, cooler, lift, stairs</small></span>
          </button>
        </div>
        {shared && (
          <>
            <SharedPlace hostel={hostel} value={where} placeId={form.placeId} labelOf={rooms.labelOf} isClosed={rooms.isClosed} onChange={(next, placeId) => {
              setWhere(next);
              set({ placeId });
            }} />
            <PlanFold hostel={hostel} block={where.block} floor={where.floor} selected={form.placeId} mine={home.placeId} labelOf={rooms.labelOf} canPick={(p) => canReportAt(p, home) && !rooms.isClosed(p)}
              onPick={(place) => {
                set({ placeId: place.id });
                if (place.id === home.placeId) setShared(false);
                else setWhere(sharedAt(place));
              }} />
          </>
        )}
        <FieldError id="place-error" message={tried ? problem : undefined} />
        {chosen && (
          <div className="field">
            <label>Exactly where (optional)
              <input value={form.spotNote} maxLength={SPOT_MAX} placeholder={SPOT_HINT[chosen.kind] ?? 'Beside the stairs'} onChange={(e) => set({ spotNote: e.target.value })} />
            </label>
          </div>
        )}
      </div>
      <StepFoot onBack={onBack}>
        <button type="button" className="primary" onClick={() => {
          if (!problem) return onNext();
          setTried(true);
        }}>Next</button>
      </StepFoot>
    </>
  );
}
