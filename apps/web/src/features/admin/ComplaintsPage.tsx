import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { AdminGate } from './AdminGate';
import { AdminLayout } from './AdminNav';
import { LoadProblem } from './LoadProblem';
import { MergeForm } from './MergeForm';
import { ModerationCard } from './ModerationCard';
import { OverrideCard } from './OverrideCard';
import { useModerationQueue } from './queries';
import { useRowFocus } from '../triage/useRowFocus';

function Console() {
  const queue = useModerationQueue();
  const items = queue.data?.items ?? [];
  const overrides = queue.data?.overrides ?? [];
  const flagged = useRowFocus(items.map((i) => i.publicId));
  const approvals = useRowFocus(overrides.map((o) => o.publicId));
  return (
    <AdminLayout titleId="admin-title" title="Flags and duplicates" lead="Reports residents asked you to look at, and two reports of the same problem.">
      <section id="flagged" className="stack" aria-labelledby="flagged-title">
        <h2 id="flagged-title" ref={flagged.fallback} tabIndex={-1}>{items.length ? `Flagged reports (${items.length})` : 'Flagged reports'}</h2>
        {queue.error && <LoadProblem error={queue.error} retry={() => void queue.refetch()} />}
        {queue.isLoading && <Skeleton rows={2} height={180} label="Loading flagged reports…" />}
        {queue.data && !items.length && <EmptyState title="Nothing to review">When residents flag a report, it appears here for a decision.</EmptyState>}
        <ul ref={flagged.list} className="queue-list">{items.map((item) => <ModerationCard key={item.publicId} item={item} leaving={flagged.leaving} />)}</ul>
      </section>
      {/* Stays while its last row leaves, so the focus has a heading to go to. */}
      {queue.data && (
        <section id="overrides" className="stack" aria-labelledby="overrides-title">
          <h2 id="overrides-title" ref={approvals.fallback} tabIndex={-1}>{overrides.length ? `Closures to approve (${overrides.length})` : 'Closures to approve'}</h2>
          <p className="hint">{overrides.length ? 'Closing a report without a photo of the finished work takes two admins.' : 'None waiting. A report closed without a photo of the finished work needs a second admin, and would appear here.'}</p>
          <ul ref={approvals.list} className="queue-list">{overrides.map((o) => <OverrideCard key={o.publicId} request={o} leaving={approvals.leaving} />)}</ul>
        </section>
      )}
      <MergeForm />
    </AdminLayout>
  );
}

export function ComplaintsPage() {
  return <AdminGate><Console /></AdminGate>;
}
