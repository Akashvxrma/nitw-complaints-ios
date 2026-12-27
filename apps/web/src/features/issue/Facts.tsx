import { CATEGORY_LABELS, type IssueDetail } from '@complaints/shared';
import { BadgeCheck, RotateCcw, TriangleAlert } from 'lucide-react';
import { SeverityBadge } from '../../components/StatusBadge';
import { when } from '../../lib/time';

/** What the band leaves out: urgency, kind, the exact date, and anything unusual about the repair. */
export function Facts({ issue }: { issue: IssueDetail }) {
  const { sla } = issue;
  return (
    <>
      <ul className="strip" aria-label="Classification">
        <li><SeverityBadge severity={issue.severity} /></li>
        <li>{CATEGORY_LABELS[issue.category]}</li>
        {issue.verifiedResolved && <li className="badge flag-ok"><BadgeCheck size={14} /> Fix confirmed</li>}
        {issue.pendingPhotoProof && <li className="badge flag-warn"><TriangleAlert size={14} /> Photo of the fix still owed</li>}
        {issue.chronicReopen && <li className="badge flag-bad"><RotateCcw size={14} /> Keeps breaking</li>}
      </ul>
      <p className="hint">
        {sla ? `${sla.closed || sla.state === 'OVERDUE' ? 'It was due' : 'Due'} ${when(sla.dueAt)}.` : 'No deadline is recorded.'}
        {issue.waitingPartsEta ? ` Waiting for parts, expected ${when(issue.waitingPartsEta)}.` : ''}
        {issue.externalTicketRef ? ` Department ticket ${issue.externalTicketRef}.` : ''}
      </p>
    </>
  );
}
