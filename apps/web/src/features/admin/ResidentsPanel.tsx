import { KIND_LABELS, type HostelCode, type ResidentRow, type RoomMove, type RoomSource } from '@complaints/shared';
import { areaLabel, HOSTELS } from '@complaints/shared/hostels';
import { ChevronDown, DoorOpen } from 'lucide-react';
import { useDeferredValue, useRef, useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { when } from '../../lib/time';
import { LoadProblem } from './LoadProblem';
import { MoveForm } from './MoveForm';
import { RESIDENT_QUERY_MIN, useResidents } from './queries';

const SOURCE: Record<RoomSource, string> = { REGISTER: 'Registered', SELF_CHANGE: 'Changed it themselves', STAFF_MOVE: 'Moved by staff' };

function Move({ move }: { move: RoomMove }) {
  const path = move.fromLabel && move.toLabel ? `${move.fromLabel} to ${move.toLabel}` : move.toLabel ? `into ${move.toLabel}` : `out of ${move.fromLabel ?? 'the hostel'}`;
  return <li><strong>{SOURCE[move.source]}</strong>, {path}, by {move.actorLabel} on {when(move.createdAt)}{move.note && <><br /><span className="hint">“{move.note}”</span></>}</li>;
}

function Resident({ resident, hostel }: { resident: ResidentRow; hostel: HostelCode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const { residence: home, moves } = resident;
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <li className="notice admin-row">
      <div>
        <h3>{resident.displayName}</h3>
        {home ? <p>{KIND_LABELS.ROOM} {home.roomLabel}, {areaLabel(home)}</p> : <p>No room now</p>}
        {home && <p className="hint">Since {when(home.since)}. {home.selfChangesLeft ? 'Can still change it once.' : 'Has used the one change; only you can move them.'}</p>}
      </div>
      <button ref={button} type="button" aria-expanded={open} aria-label={`Move ${resident.displayName}`} onClick={() => setOpen(!open)}><DoorOpen size={18} />{home ? 'Move' : 'Give a room'}</button>
      {open && <MoveForm resident={resident} hostel={home?.hostelCode ?? hostel} onClose={close} />}
      {moves.length > 0 && (
        <details className="fold">
          <summary>Room history ({moves.length})<ChevronDown size={16} aria-hidden="true" /></summary>
          <ol className="admin-moves">{moves.map((move) => <Move key={move.createdAt} move={move} />)}</ol>
        </details>
      )}
    </li>
  );
}

export function ResidentsPanel({ hostel }: { hostel: HostelCode }) {
  const [q, setQ] = useState('');
  const asked = useDeferredValue(q.trim());
  const search = useResidents(asked, hostel);
  const ready = asked.length >= RESIDENT_QUERY_MIN;
  const residents = ready ? (search.data?.residents ?? []) : [];
  return (
    <section className="stack" aria-labelledby="residents-title">
      <h2 id="residents-title">Residents</h2>
      <label>Find someone
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={hostel === 'K18' ? 'Priya, or B3-12' : 'Priya, or 2314'} autoComplete="off" />
      </label>
      {search.error && <LoadProblem error={search.error} retry={() => void search.refetch()} />}
      {search.isLoading && <Skeleton rows={3} height={96} label="Looking for residents…" />}
      {!ready && <p className="hint">Type at least two letters, a room number, or a full NITW email address.</p>}
      {ready && search.isSuccess && !residents.length && <EmptyState title="No resident found">Check the spelling, or try the room number. Only students who registered in {HOSTELS[hostel].shortName} are listed.</EmptyState>}
      <ul className="queue-list">{residents.map((r) => <Resident key={r.userId} resident={r} hostel={hostel} />)}</ul>
    </section>
  );
}
