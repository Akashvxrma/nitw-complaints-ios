import { floorName, type HostelCode } from '@complaints/shared';
import { areaLabel, findPlace, HOSTELS, partName } from '@complaints/shared/hostels';
import { getRouteApi } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, ChevronLeft } from 'lucide-react';
import { FloorList } from '../../components/hostel-plan/FloorList';
import { addUp, countWords, floorKey, type LiveIndex } from '../../components/hostel-plan/heat';
import { HeatKey } from '../../components/hostel-plan/HeatKey';
import { AreaSelects, PlaceSelect } from '../../components/hostel-plan/PlaceSelects';
import { BuildingView, FloorView } from '../../components/hostel-scene/HostelViews';
import { PageHeader } from '../../components/PageHeader';
import { useSession } from '../../lib/session';
import { hostelsOf } from '../auth/roles';
import { fitHostel } from '../feed/search';
import { HostelSwitch } from '../places/HostelSwitch';
import { NoHostel } from '../places/NoHostel';
import { useLive, useRooms } from '../places/queries';
import { ApproxNote } from '../residence/ApproxNote';
import { PlaceCard } from './PlaceCard';
import type { BuildingSearch } from './search';
import '../../styles/building.css';

const route = getRouteApi('/building');
type Go = (next: BuildingSearch) => void;

export function BuildingPage() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const hostels = hostelsOf(useSession().user);
  const hostel = search.hostel && hostels.includes(search.hostel) ? search.hostel : hostels[0];
  const live = useLive(hostel);
  if (!hostel) return <NoHostel />;
  const { block, floor } = fitHostel(search, hostel);
  const place = search.place && findPlace(search.place)?.hostelCode === hostel ? search.place : null;
  const go: Go = (next) => void navigate({ search: { hostel: search.hostel, ...next }, resetScroll: false });
  const problem = live.isError && <p className="offline-note" role="status">The complaint counts did not load, so nothing is coloured. <button type="button" onClick={() => void live.refetch()}>Try again</button></p>;

  return (
    <div className="building-page">
      {floor === undefined
        ? <Whole hostel={hostel} hostels={hostels} block={block} live={live.index} go={go}>{problem}</Whole>
        : <Storey hostel={hostel} block={block} floor={floor} place={place} live={live.index} go={go}>{problem}</Storey>}
    </div>
  );
}

type WholeProps = { hostel: HostelCode; hostels: HostelCode[]; block?: string; live: LiveIndex; go: Go; children: React.ReactNode };

function Whole({ hostel, hostels, block, live, go, children }: WholeProps) {
  return (
    <>
      <PageHeader title={HOSTELS[hostel].shortName} lead="Choose a floor to open it up." actions={<HostelSwitch hostels={hostels} value={hostel} onChange={(next) => go({ hostel: next })} />} />
      {children}
      <div className="building-split">
        <div className="building-view">
          <BuildingView hostel={hostel} floors={live.floors} block={block} onPick={(floor, part) => go({ floor, block: part })} label={`${HOSTELS[hostel].name}. The list of floors opens the same floors.`} />
          <HeatKey />
        </div>
        <FloorList hostel={hostel} floors={live.floors} block={block} onPick={(floor) => go({ floor, block })} />
      </div>
      <ApproxNote />
    </>
  );
}

type StoreyProps = { hostel: HostelCode; block?: string; floor: number; place: string | null; live: LiveIndex; go: Go; children: React.ReactNode };

function Storey({ hostel, block, floor, place, live, go, children }: StoreyProps) {
  const home = useSession().user?.residence ?? null;
  const { levels, parts, partWord } = HOSTELS[hostel];
  const rooms = useRooms(hostel, block, floor);
  const chosen = place ? findPlace(place) : undefined;
  const count = addUp((block ? [block] : parts.map((p) => p.code)).map((code) => live.floors.get(floorKey(code, floor))));
  const pick = (id: string) => {
    const next = findPlace(id);
    if (next) go({ block: block ?? next.block, floor, place: id });
  };
  return (
    <>
      <PageHeader title={block ? areaLabel({ hostelCode: hostel, block, floor }) : floorName(floor)} lead={`${countWords(count)[0]!.toUpperCase()}${countWords(count).slice(1)} here.`}
        crumb={<button type="button" className="ghost crumb" onClick={() => go({})}><ChevronLeft size={18} />Whole building</button>}
        actions={
          <>
            <button type="button" disabled={floor === 0} onClick={() => go({ block, floor: floor - 1 })}><ArrowDown size={18} />Floor below</button>
            <button type="button" disabled={floor === levels - 1} onClick={() => go({ block, floor: floor + 1 })}><ArrowUp size={18} />Floor above</button>
          </>
        } />
      {children}
      <div className="building-split">
        <div className="building-view">
          <FloorView hostel={hostel} block={block} floor={floor} selected={place} mine={home?.placeId} counts={live.places} labelOf={rooms.labelOf} onPick={pick} label={`${floorName(floor)}${block ? `, ${partName(hostel, block)}` : ''}`} />
          <HeatKey mine={home?.floor === floor && home.hostelCode === hostel} />
        </div>
        <div className="building-side">
          <div className="building-fields">
            <AreaSelects hostel={hostel} value={{ block, floor }} onChange={(where) => go(where)} optional />
            {block
              ? <PlaceSelect hostel={hostel} block={block} floor={floor} value={place} onChange={pick} canPick={() => true} labelOf={rooms.labelOf} label="Room or place" />
              : <p className="hint">Choose a {partWord.toLowerCase()} to see its rooms large, or press a place on the plan.</p>}
          </div>
          {chosen && <PlaceCard place={chosen} label={rooms.labelOf(chosen)} closed={rooms.isClosed(chosen)} home={home} count={live.places.get(chosen.id)} floorCount={live.floors.get(floorKey(chosen.block, chosen.floor))} />}
        </div>
      </div>
      <ApproxNote />
    </>
  );
}
