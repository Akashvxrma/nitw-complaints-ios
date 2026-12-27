// What only this browser knows: unsent drafts and anonymous follows.
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { readWatchlist, unwatch } from '../../lib/watchlist';
import { InlineConfirm } from '../admin/InlineConfirm';
import { useDrafts } from '../report/outbox';
import { QueuedDrafts } from '../report/QueuedDrafts';
import { useRowFocus } from '../triage/useRowFocus';

export function DeviceTab() {
  const drafts = useDrafts();
  const [watched, setWatched] = useState(readWatchlist);
  const { list, fallback, leaving } = useRowFocus(watched.map((w) => w.publicId));
  const remove = async (publicId: string) => {
    leaving(publicId);
    unwatch(publicId);
    setWatched(readWatchlist());
  };
  return (
    <div className="mine-device">
      <section aria-labelledby="mine-drafts">
        <h3 id="mine-drafts">Waiting to be sent</h3>
        {drafts.length ? <QueuedDrafts /> : <p className="hint">Nothing is waiting. A report you finish without a connection stays here until you are back online.</p>}
      </section>
      <section aria-labelledby="mine-anonymous">
        <h3 id="mine-anonymous" ref={fallback} tabIndex={-1}>Anonymous reports</h3>
        <p className="hint">These are not linked to your account, so nobody can restore this list. Signing out clears it.</p>
        {!watched.length && <EmptyState title="No anonymous reports from this browser" action={<Link to="/report" className="button">Report a problem</Link>}>
          Hide your name when you report something, and it is listed here.
        </EmptyState>}
        <ul ref={list} className="queue-list">
          {watched.map((w) => (
            <li key={w.publicId} className="notice mine-row" data-row={w.publicId} tabIndex={-1}>
              <div>
                <h4><Link to="/i/$issueId" params={{ issueId: w.publicId }}>{w.title}</Link></h4>
                <p className="mine-meta">
                  <span className="mono">{w.publicId}</span>
                  <span>You {w.kind === 'reported' ? 'reported' : 'added to'} this anonymously</span>
                </p>
              </div>
              <InlineConfirm className="ghost" label="Remove from list" name={`Remove ${w.title} from this list`} confirm="Remove"
                question="The report stays in the feed, but this browser forgets it was yours." onConfirm={() => remove(w.publicId)} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
