import type { HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { QueryState } from '../../components/QueryState';
import { Skeleton } from '../../components/Skeleton';
import { userMessage } from '../../lib/errors';
import { useSession } from '../../lib/session';
import { hostelsOf, isStaff } from '../auth/roles';
import { HostelSwitch } from '../places/HostelSwitch';
import { NoHostel } from '../places/NoHostel';
import { Figures } from './Figures';
import { useExport, useMetrics } from './queries';
import { verdict } from './verdict';
import '../../styles/insights.css';

/** How the hostel is being looked after, for everyone in it. */
export function MetricsPage() {
  const { user } = useSession();
  const hostels = hostelsOf(user);
  const [picked, setPicked] = useState<HostelCode | undefined>(hostels[0]);
  const hostel = picked ?? hostels[0];
  if (!hostel) return <NoHostel />;
  return <Metrics hostel={hostel} hostels={hostels} staff={isStaff(user?.role)} onHostel={setPicked} />;
}

type Props = { hostel: HostelCode; hostels: HostelCode[]; staff: boolean; onHostel: (hostel: HostelCode) => void };

function Metrics({ hostel, hostels, staff, onHostel }: Props) {
  const metrics = useMetrics(hostel);
  const file = useExport(hostel);
  return (
    <section className="insights metrics" aria-labelledby="metrics-title">
      <PageHeader id="metrics-title" title={`How is ${HOSTELS[hostel].shortName} doing?`} lead={metrics.data && verdict(metrics.data.scorecard)} actions={
        <>
          <HostelSwitch hostels={hostels} value={hostel} onChange={onHostel} />
          {staff && <button type="button" disabled={file.isPending} onClick={() => file.mutate()}><Download size={18} />{file.isPending ? 'Preparing…' : 'Download'}</button>}
        </>
      } />
      {file.error && <p className="problem" role="alert">{userMessage(file.error)}</p>}
      {metrics.data ? <Figures data={metrics.data} /> : metrics.error ? <QueryState error={metrics.error} retry={() => void metrics.refetch()} /> : <Skeleton rows={4} height={140} label="Adding up the figures…" />}
    </section>
  );
}
