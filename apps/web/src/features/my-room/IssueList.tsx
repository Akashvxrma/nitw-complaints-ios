import type { MyIssue } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { ago } from '../../lib/time';
import { newsByReport, newsFirst, progressOf } from './progress';
import { useInbox, useMarkRead } from './queries';
import { StageBar } from './StageBar';

/** Each row answers "what happened to it?": what is new, where it stands, and what comes next. */
export function IssueList({ issues }: { issues: MyIssue[] }) {
  const read = useMarkRead();
  const news = newsByReport(useInbox().data?.items ?? []);
  return (
    <ul className="queue-list">
      {newsFirst(issues, news).map((i) => {
        const { steps, next, deadline, late } = progressOf(i);
        const fresh = news.get(i.publicId);
        return (
          <li key={i.publicId} className="notice mine-row" data-unread={!!fresh}>
            <div>
              <h3>
                <Link to="/i/$issueId" params={{ issueId: i.publicId }} onClick={() => fresh?.forEach((n) => read.mutate(n.id))}>{i.title}</Link>
              </h3>
              {fresh && <p className="mine-news"><Bell size={16} aria-hidden="true" /><span>New: {fresh[0]!.title}</span></p>}
              <p>{next}</p>
            </div>
            <div className="mine-progress">
              <StageBar steps={steps} status={i.status} />
              {deadline && <p className={late ? 'mine-late' : undefined}>{deadline}</p>}
            </div>
            <p className="mine-meta">
              <span className="mono">{i.publicId}</span>
              <span>Updated {ago(i.updatedAt)}</span>
              <span>{i.upvotes === 1 ? '1 upvote' : `${i.upvotes} upvotes`}</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
