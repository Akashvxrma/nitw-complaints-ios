import { BULK_MAX, CATEGORIES, isClosed, type Category, type TriageQuery } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { Skeleton } from '../../components/Skeleton';
import { userMessage } from '../../lib/errors';
import { useSession } from '../../lib/session';
import { toast } from '../../lib/toast';
import '../../styles/triage.css';
import { BulkBar } from './BulkBar';
import { Filters } from './Filters';
import { hostelsOf, isManager, isStaff } from '../auth/roles';
import { useQueue, useTriageAction, type Action } from './queries';
import { TriageCard } from './TriageCard';
import { useRowFocus } from './useRowFocus';
import { doneMessage } from './words';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** FR-26: the resolver's queue, highest priority first. */
export function TriagePage() {
  const { user, ready } = useSession();
  const [filter, setFilter] = useState<TriageQuery>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [bulk, setBulk] = useState<{ busy: boolean; problem: string | null }>({ busy: false, problem: null });
  const staff = isStaff(user?.role);
  const queue = useQueue(filter, staff);
  const action = useTriageAction();
  const items = queue.data?.items ?? [];
  const { list, fallback, leaving, settled } = useRowFocus(items.map((i) => i.publicId));

  if (!ready) return <p className="page-state" role="status">Loading…</p>;
  if (!user || !staff) {
    return (
      <div className="page-state">
        <h1>The work queue is for staff</h1>
        <p>Repair staff and wardens work through complaints here.</p>
        <Link to="/" className="button primary">See the complaints</Link>
      </div>
    );
  }

  // Wardens and the admin cover every kind of problem; repair staff only their own.
  const manager = isManager(user.role);
  const hostels = hostelsOf(user);
  const openIds = items.filter((i) => i.status === 'Open').map((i) => i.publicId);
  const chosen = selected.filter((id) => openIds.includes(id));
  const filtered = Object.values(filter).some(Boolean);
  const total = queue.data?.total ?? 0;
  const cover = `${hostels.map((code) => HOSTELS[code].shortName).join(' and ') || 'no hostel yet'}, ${manager ? 'every kind of problem' : `${user.assignedCategories.length} kind${user.assignedCategories.length === 1 ? '' : 's'} of problem`}`;

  const send = async (next: Action) => toast(doneMessage(next, await action.mutateAsync(next)));
  /** One row's write. A failure goes back to the row, which shows it beside its buttons. */
  const run = async (publicId: string, next: Action) => {
    leaving(publicId);
    try {
      await send(next);
      settled(publicId);
    } catch (error) {
      leaving(null);
      throw error;
    }
  };
  const acknowledgeChosen = async () => {
    setBulk({ busy: true, problem: null });
    try {
      await send({ kind: 'acknowledge', publicIds: chosen.slice(0, BULK_MAX) });
      setSelected(chosen.slice(BULK_MAX));
      setBulk({ busy: false, problem: null });
      fallback.current?.focus();
    } catch (error) {
      setBulk({ busy: false, problem: userMessage(error) });
    }
  };

  return (
    <section className="queue-page" aria-labelledby="queue-title">
      <PageHeader id="queue-title" title="Work queue" lead={`Most urgent first. You cover ${cover}.`} />
      <Filters filter={filter} categories={manager ? CATEGORIES : (user.assignedCategories as Category[])} hostels={hostels} onChange={setFilter} />
      {queue.error && (
        <div className="triage-problem" role="alert">
          <p className="problem">{userMessage(queue.error)}</p>
          <button type="button" onClick={() => void queue.refetch()}>Retry</button>
        </div>
      )}
      {queue.isLoading && <Skeleton rows={5} height={104} label="Loading the queue…" />}
      {queue.data && (
        <h2 ref={fallback} tabIndex={-1} className="triage-count">
          <span role="status">{count(total, 'report')} {filtered ? `${total === 1 ? 'matches' : 'match'} these filters` : 'left to handle'}</span>
          {total > items.length && <span className="hint"> Showing the {items.length} most urgent.</span>}
        </h2>
      )}
      {(openIds.length > 1 || chosen.length > 0) && <BulkBar open={openIds.length} chosen={chosen.length} busy={bulk.busy} onAll={(on) => setSelected(on ? openIds : [])} onAcknowledge={() => void acknowledgeChosen()} />}
      {bulk.problem && <p className="problem" role="alert">{bulk.problem}</p>}
      {queue.data && !items.length && (filtered ? (
        <EmptyState title="Nothing matches" action={<button type="button" onClick={() => setFilter({})}>Reset filters</button>}>No report in your queue fits every filter you chose.</EmptyState>
      ) : (
        <EmptyState title="Your queue is clear" action={<Link to="/building" className="button">Look at the building</Link>}>New reports appear here within a minute.</EmptyState>
      ))}
      <ul ref={list} className="queue-list" aria-labelledby="queue-title">
        {items.map((item, i) => (
          <TriageCard key={item.publicId} item={item} first={i === 0 && !isClosed(item.status)} lead={i === 0 && !chosen.length} selected={chosen.includes(item.publicId)} run={(next) => run(item.publicId, next)}
            onSelect={(on) => setSelected((s) => (on ? [...s, item.publicId] : s.filter((id) => id !== item.publicId)))} />
        ))}
      </ul>
    </section>
  );
}
