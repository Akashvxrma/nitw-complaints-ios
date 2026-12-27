import type { Category, HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { Camera } from 'lucide-react';
import { addUp } from '../../components/hostel-plan/heat';
import { useLive } from '../places/queries';
import { HostelSwitch } from '../places/HostelSwitch';
import { CATEGORY_ICONS } from '../report/category-icons';

/** The problems people have most, in the word they would use. Everything else is one press away too. */
const QUICK: [Category, string][] = [
  ['WASHROOM', 'Washroom'], ['WATER_SUPPLY', 'Water'], ['ELECTRICAL', 'Power'], ['WIFI_NETWORK', 'Wi-Fi'],
  ['LIFT', 'Lift'], ['MESS_HYGIENE', 'Mess'], ['CLEANING', 'Cleaning'],
];

type Props = { hostel: HostelCode; hostels: HostelCode[]; canReport: boolean; onHostel: (next: HostelCode) => void };

/** The top of the home page: for a resident, pressing what is broken starts the report. */
export function FeedHero({ hostel, hostels, canReport, onHostel }: Props) {
  const live = useLive(hostel);
  const name = HOSTELS[hostel].shortName;
  const { open, overdue } = addUp([...live.index.floors.values()]);
  return (
    <header className="hero">
      <div className="hero-head">
        <h1>{canReport ? `What’s broken in ${name}?` : `${name} right now`}</h1>
        {live.isSuccess && <p>{open === 0 ? 'Nothing is waiting to be fixed.' : <><b>{open}</b> waiting to be fixed{overdue > 0 && <>, <b>{overdue}</b> late</>}</>}</p>}
      </div>
      <HostelSwitch hostels={hostels} value={hostel} onChange={onHostel} />
      {canReport && (
        <nav className="hero-kinds" aria-label="Report a problem">
          {QUICK.map(([category, label]) => {
            const Icon = CATEGORY_ICONS[category];
            return <Link key={category} to="/report" search={{ category }}><Icon size={26} aria-hidden="true" />{label}</Link>;
          })}
          <Link to="/report"><Camera size={26} aria-hidden="true" />Other</Link>
        </nav>
      )}
    </header>
  );
}
