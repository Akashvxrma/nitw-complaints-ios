import type { HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { useState } from 'react';
import { useSession } from '../../lib/session';
import { hostelsOf } from '../auth/roles';
import { HostelSwitch } from '../places/HostelSwitch';
import { NoHostel } from '../places/NoHostel';
import { AdminGate } from './AdminGate';
import { AdminLayout } from './AdminNav';
import { ResidentsPanel } from './ResidentsPanel';
import { RoomEditor } from './RoomEditor';

function Console() {
  const hostels = hostelsOf(useSession().user);
  const [picked, setPicked] = useState<HostelCode | undefined>(hostels[0]);
  const hostel = picked && hostels.includes(picked) ? picked : hostels[0];
  if (!hostel) return <NoHostel />;
  return (
    <AdminLayout titleId="admin-title" title={`Residents and rooms in ${HOSTELS[hostel].shortName}`} lead="Move a resident, or correct a door number, its beds, or a place that is closed.">
      <HostelSwitch hostels={hostels} value={hostel} onChange={setPicked} />
      <ResidentsPanel key={hostel} hostel={hostel} />
      <RoomEditor key={`rooms-${hostel}`} hostel={hostel} />
    </AdminLayout>
  );
}

/** Wardens and the admin: who lives where, and what the doors say. */
export function AdminPage() {
  return <AdminGate><Console /></AdminGate>;
}
