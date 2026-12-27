import type { HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { getRouteApi } from '@tanstack/react-router';
import { FloorList } from '../../components/hostel-plan/FloorList';
import { HeatKey } from '../../components/hostel-plan/HeatKey';
import { useSession } from '../../lib/session';
import { hostelsOf } from '../auth/roles';
import { NoHostel } from '../places/NoHostel';
import { useLive } from '../places/queries';
import { FeedFilters } from './FeedFilters';
import { FeedHero } from './FeedHero';
import { FeedList } from './FeedList';
import { fitHostel, type FeedSearch } from './search';
import '../../styles/feed.css';
import '../../styles/plan.css';

const route = getRouteApi('/');

export function FeedPage() {
  const raw = route.useSearch();
  const navigate = route.useNavigate();
  const { user } = useSession();
  const hostels = hostelsOf(user);
  const hostel = raw.hostel && hostels.includes(raw.hostel) ? raw.hostel : hostels[0];
  if (!hostel) return <NoHostel />;
  return <Feed key={hostel} hostel={hostel} hostels={hostels} search={fitHostel(raw, hostel)} canVote={user?.role === 'STUDENT'}
    onChange={(next) => void navigate({ search: next, replace: true, resetScroll: false })} />;
}

type Props = { hostel: HostelCode; hostels: HostelCode[]; search: FeedSearch; canVote: boolean; onChange: (next: FeedSearch) => void };

function Feed({ hostel, hostels, search, canVote, onChange }: Props) {
  const live = useLive(hostel);
  return (
    <div className="feed-page">
      <FeedHero hostel={hostel} hostels={hostels} canReport={canVote} onHostel={(next) => onChange({ ...search, hostel: next, block: undefined, floor: undefined })} />
      <div className="feed-list-side">
        <FeedFilters hostel={hostel} search={search} onChange={onChange} />
        <FeedList hostel={hostel} search={search} canVote={canVote} />
      </div>
      <aside className="feed-floors" aria-labelledby="floors-title">
        <h2 id="floors-title">By floor</h2>
        <p className="hint">One square for each {HOSTELS[hostel].partWord.toLowerCase()}. Press a floor to see only its complaints.</p>
        <FloorList hostel={hostel} floors={live.index.floors} value={search.floor} onPick={(floor) => onChange({ ...search, floor: floor === search.floor ? undefined : floor })} />
        <HeatKey />
      </aside>
    </div>
  );
}
