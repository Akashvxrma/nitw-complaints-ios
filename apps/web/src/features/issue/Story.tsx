import { CATEGORY_LABELS, type HistoryItem, type IssueDetail } from '@complaints/shared';
import { ArrowUpRight, CircleDot, Eye, GitMerge, MessageSquare, Siren, Ticket, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { StatusIcon } from '../../components/StatusBadge';
import { STATUS_WORDS, toneOf } from '../../components/status-words';
import { Fold } from './Fold';
import { ago, when } from '../../lib/time';
import { placeText, times } from './place';

const KIND = { initial_report: 'Report', observation: 'Added detail', resolution_note: 'Resolution', dispute_note: 'Still broken' } as const;
const SHOWN = 3;

export function About({ issue }: { issue: IssueDetail }) {
  const votes = [
    issue.verifiedCount > 0 && `${issue.verifiedCount} confirmed the fix`,
    issue.disputedCount > 0 && `${issue.disputedCount} said it is still broken`,
  ].filter(Boolean).join(', ');
  return (
    <section className="card" aria-labelledby="about-title">
      <h2 id="about-title">Details</h2>
      <p className="about-text">{issue.description || 'No further details given.'}</p>
      <dl className="ticket-facts">
        <dt>Category</dt><dd>{CATEGORY_LABELS[issue.category]}</dd>
        <dt>Place</dt><dd>{placeText(issue)}{!issue.place.exact && <span className="hint"> (the room is hidden from other residents)</span>}</dd>
        <dt>Reported by</dt><dd>{issue.authorDisplay}, {when(issue.createdAt)}</dd>
        {issue.spotNote && <><dt>Exactly where</dt><dd>{issue.spotNote}</dd></>}
        {issue.resolvedAt && <><dt>Last resolved</dt><dd>{when(issue.resolvedAt)}</dd></>}
        {votes && <><dt>Checks</dt><dd>{votes}</dd></>}
        {issue.reopenCount > 0 && <><dt>Reopened</dt><dd>{times(issue.reopenCount)}</dd></>}
      </dl>
    </section>
  );
}

// Entries that do not move the status. The rest are named by the status they moved to.
const EVENT: Partial<Record<HistoryItem['eventType'], [string, LucideIcon]>> = {
  CREATED: ['Reported', CircleDot],
  ESCALATED: ['Escalated', Siren],
  MERGED: ['Merged', GitMerge],
  OBSERVED: ['Detail added', MessageSquare],
  TICKET_LINKED: ['Department ticket linked', Ticket],
  REASSIGNED: ['Passed to another team', ArrowUpRight],
  VERIFIED: ['Fix confirmed', Eye],
  MODERATED: ['Checked by the warden', Eye],
};

/** FR-14: append-only, so there is nothing to edit or delete here. Newest first: that is what people come back for. */
export function Timeline({ issue }: { issue: IssueDetail }) {
  const entries = [...issue.history].reverse();
  const latest = entries[0];
  const gist = latest ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}, the latest ${ago(latest.createdAt)}` : 'Nothing recorded yet';
  return (
    <Fold title="Timeline" summary={gist}>
      {entries.length === 0 && <p className="hint">Nothing has been recorded yet.</p>}
      <ol className="timeline">
        {entries.map((h, i) => {
          const [label, Icon] = EVENT[h.eventType] ?? [h.toStatus ?? 'Updated', CircleDot];
          const created = h.eventType === 'CREATED';
          return (
            <li key={i} data-tone={h.toStatus && !created ? toneOf(h.toStatus) : undefined}>
              <span className="timeline-mark" aria-hidden="true">{h.toStatus && !created ? <StatusIcon status={h.toStatus} size={16} /> : <Icon size={16} />}</span>
              <strong>{created ? label : (h.toStatus ? STATUS_WORDS[h.toStatus] : label)}</strong>
              {h.note && <p>{h.note}</p>}
              <p className="timeline-by">
                <span>{h.actorLabel}</span>
                <time dateTime={new Date(h.createdAt).toISOString()}>{when(h.createdAt)}</time>
              </p>
            </li>
          );
        })}
      </ol>
    </Fold>
  );
}

/** What each person wrote: the first report, then added details, repairs and disputes. */
export function Reports({ issue }: { issue: IssueDetail }) {
  const [all, setAll] = useState(false);
  const { reports } = issue;
  if (!reports.length) return null;
  return (
    <section className="card" aria-labelledby="reports-title">
      <h2 id="reports-title">What people said ({reports.length})</h2>
      <ol className="said">
        {(all ? reports : reports.slice(0, SHOWN)).map((r, i) => (
          <li key={i}>
            <strong>{KIND[r.kind]}</strong>
            {r.body && <p>{r.body}</p>}
            <p className="timeline-by">
              <span>{r.authorLabel}</span>
              <time dateTime={new Date(r.createdAt).toISOString()}>{ago(r.createdAt)}</time>
              {r.severityVote && <span>Rated {r.severityVote} urgency</span>}
            </p>
          </li>
        ))}
      </ol>
      {reports.length > SHOWN && <button type="button" className="soft" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${reports.length}`}</button>}
    </section>
  );
}
