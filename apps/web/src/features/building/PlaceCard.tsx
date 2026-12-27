import type { Place, Residence } from '@complaints/shared';
import { areaLabel } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { Camera } from 'lucide-react';
import { countWords, type Count } from '../../components/hostel-plan/heat';
import { useSession } from '../../lib/session';
import { isManager } from '../auth/roles';
import { canReportAt, isBedroom } from '../places/rules';
import { PlaceTag } from './PlaceTag';

type Props = { place: Place; label: string; closed: boolean; home: Residence | null; count: Count | undefined; floorCount: Count | undefined };

/** The place that was picked. Someone else's room shows nothing of its own, not even that it has no complaints. */
export function PlaceCard({ place, label, closed, home, count, floorCount }: Props) {
  const role = useSession().user?.role;
  const room = isBedroom(place);
  const mine = place.id === home?.placeId;
  const area = areaLabel(place);
  return (
    <section className="panel place-card" aria-label="The place you picked">
      <h2>{room ? `Room ${label}` : label}{mine && ', your room'}</h2>
      {closed ? <p>The hostel office has closed this place, so it cannot be reported.</p>
        : mine ? <p>Your own complaints are under <Link to="/my-room">My room</Link>.</p>
          : room ? <p>Complaints about a room are private to the people in it. {area} has {countWords(floorCount)} in all.</p>
            : <p>{count?.open ? `${countWords(count)} here.` : 'Nothing open here.'}</p>}
      <div className="actions">
        {role === 'STUDENT' && !closed && canReportAt(place, home) && <Link to="/report" search={{ place: place.id }} className="button primary"><Camera size={18} />Report here</Link>}
        <Link to="/" search={{ hostel: place.hostelCode, block: place.block, floor: place.floor }} className="button">Complaints on this floor</Link>
      </div>
      {isManager(role) && !room && !closed && <PlaceTag key={place.id} place={place} label={`${label}, ${area}`} />}
    </section>
  );
}
