import type { IssueStatus, SlaProgress } from '@complaints/shared';
import type { ReactNode } from 'react';
import { StatusIcon } from './StatusBadge';
import { dueWords, STATUS_WORDS, toneOf } from './status-words';

/** How a report stands, in one sentence on a solid ground: "Being fixed, due tomorrow". One per page. */
export function StatusBand({ status, sla, children }: { status: IssueStatus; sla: SlaProgress | null; children?: ReactNode }) {
  const due = dueWords(sla);
  return (
    <div className="band" data-tone={toneOf(status, sla)}>
      <StatusIcon status={status} size={26} />
      <div>
        <p className="band-words">{STATUS_WORDS[status]}{due && `, ${due}`}</p>
        {children && <div className="band-note">{children}</div>}
      </div>
    </div>
  );
}
