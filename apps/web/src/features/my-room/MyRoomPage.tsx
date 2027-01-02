import type { Residence } from '@complaints/shared';
import { areaLabel, HOSTELS } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { Camera } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../lib/session';
import { reportHome } from '../report/outbox';
import { ChangeRoom } from '../residence/ChangeRoom';
import { MyComplaints } from './MyComplaints';
import '../../styles/mine.css';

const since = (t: number) => new Date(t).toLocaleDateString('en-IN', { dateStyle: 'long' });

export function MyRoomPage() {
  const online = useSession().user;
  const home = reportHome();
  if (!home) {
    return (
      <div className="page-state">
        <h1>No room to show</h1>
        <p>Only students who registered a room have this page.</p>
        <Link to="/" className="button primary">See the complaints</Link>
      </div>
    );
  }
  return (
    <div className="queue-page my-room">
      <Room home={home} canChange={online !== null} />
      <MyComplaints />
    </div>
  );
}

function Room({ home, canChange }: { home: Residence; canChange: boolean }) {
  const [moving, setMoving] = useState(false);
  return (
    <section aria-labelledby="room-title">
      <div className="stack room-top">
        <h1 id="room-title" className="door-plate">
          <span>My room</span> <strong>{home.roomLabel}</strong> <span>{areaLabel(home)}, {HOSTELS[home.hostelCode].shortName}</span>
        </h1>
        <p className="hint">Since {since(home.since)}. Other residents never see this number.</p>
        <div className="actions"><Link to="/report" search={{ place: home.placeId }} className="button primary"><Camera size={18} />Report something in my room</Link></div>
        {canChange && <div className="room-change stack"><h2>If you move</h2><ChangeRoom home={home} open={moving} onOpen={setMoving} /></div>}
        <p className="hint">Leaving NITW? You can <Link to="/privacy">delete your account</Link>.</p>
      </div>
    </section>
  );
}
