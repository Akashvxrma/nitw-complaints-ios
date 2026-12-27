import { NOTIFICATION_FREQUENCIES, type NotificationFrequency } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import type { MouseEvent } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { ago } from '../../lib/time';
import { useInbox, useMarkRead, useSetFrequency } from './queries';

const FREQUENCY: Record<NotificationFrequency, string> = { INSTANT: 'Instant', DAILY_DIGEST: 'Daily digest', IN_APP_ONLY: 'In-app only' };

export function Inbox() {
  const inbox = useInbox();
  const read = useMarkRead();
  const frequency = useSetFrequency();
  const items = inbox.data?.items ?? [];
  const markRead = (id: string) => (e: MouseEvent<HTMLButtonElement>) => {
    // The button goes once the notice is read, so its row takes the focus first.
    e.currentTarget.closest('li')?.focus();
    read.mutate(id);
  };

  return (
    <div className="mine-inbox">
      {(inbox.error ?? read.error) && (
        <div className="triage-problem" role="alert">
          <p className="problem">{userMessage(inbox.error ?? read.error)}</p>
          {inbox.error && <button type="button" onClick={() => void inbox.refetch()}>Retry</button>}
        </div>
      )}
      {inbox.isLoading && <Skeleton height={96} label="Loading notifications…" />}
      {inbox.data && !items.length && <EmptyState title="No notifications yet">When a complaint you made or upvoted changes, you hear about it here.</EmptyState>}
      <ul className="queue-list">
        {items.map((n) => (
          <li key={n.id} className="notice mine-row" data-unread={n.readAt === null} tabIndex={-1}>
            <div>
              <h3>{n.readAt === null && <span className="mine-new">New</span>}{n.title}</h3>
              <p>{n.body}</p>
              <p className="mine-meta">{ago(n.createdAt)}</p>
            </div>
            <div className="actions">
              {n.publicId && (
                <Link className="button" to="/i/$issueId" params={{ issueId: n.publicId }} onClick={() => n.readAt === null && read.mutate(n.id)}>Open<span className="visually-hidden">: {n.title}</span></Link>
              )}
              {n.readAt === null && <button type="button" className="ghost" onClick={markRead(n.id)}>Mark read</button>}
            </div>
          </li>
        ))}
      </ul>
      {inbox.data && (
        <fieldset className="mine-alerts">
          <legend>How to alert me</legend>
          <div className="segmented">
            {NOTIFICATION_FREQUENCIES.map((f) => (
              <button key={f} type="button" aria-pressed={inbox.data.frequency === f} aria-disabled={frequency.isPending}
                onClick={() => !frequency.isPending && frequency.mutate(f, { onSuccess: () => toast(`Alerts set to ${FREQUENCY[f].toLowerCase()}`) })}>
                {FREQUENCY[f]}
              </button>
            ))}
          </div>
          {frequency.error && <p className="problem" role="alert">{userMessage(frequency.error)}</p>}
          <p className="hint">Email and push are not switched on yet. Every change appears here whichever you choose.</p>
        </fieldset>
      )}
    </div>
  );
}
