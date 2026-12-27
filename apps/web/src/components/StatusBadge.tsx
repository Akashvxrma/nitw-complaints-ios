import type { IssueStatus, Severity, SlaProgress } from '@complaints/shared';
import { Archive, CircleCheck, Clock, Eye, RotateCcw, Search, TriangleAlert, Wrench, type LucideIcon } from 'lucide-react';
import { dueWords, STATUS_WORDS, toneOf } from './status-words';

const STATUS_ICON: Record<IssueStatus, LucideIcon> = {
  Open: Clock, Acknowledged: Eye, 'Under review': Search, 'In progress': Wrench, Resolved: CircleCheck, Reopened: RotateCcw, Archived: Archive,
};
export const SEVERITY_WORDS: Record<Severity, string> = { high: 'High severity', medium: 'Medium severity', low: 'Low severity' };

export function StatusIcon({ status, size = 15 }: { status: IssueStatus; size?: number }) {
  const Icon = STATUS_ICON[status];
  return <Icon size={size} aria-hidden="true" />;
}

/** The band's small form, for rows. Give it the clock and it says the deadline too. */
export function StatusBadge({ status, sla }: { status: IssueStatus; sla?: SlaProgress | null }) {
  const due = dueWords(sla);
  return <span className="badge" data-tone={toneOf(status, sla)}><StatusIcon status={status} />{STATUS_WORDS[status]}{due && `, ${due}`}</span>;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`badge sev-${severity}`}>{severity === 'high' && <TriangleAlert size={15} aria-hidden="true" />}{SEVERITY_WORDS[severity]}</span>;
}
