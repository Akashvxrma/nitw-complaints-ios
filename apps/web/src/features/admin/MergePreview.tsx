import { CATEGORY_LABELS, type IssueDetail } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Skeleton } from '../../components/Skeleton';
import { StatusBadge } from '../../components/StatusBadge';
import { placeText } from '../issue/place';
import { useIssue } from '../issue/queries';
import { InlineConfirm } from './InlineConfirm';
import { LoadProblem } from './LoadProblem';
import { mergeProblem } from './rules';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Side({ heading, issue }: { heading: string; issue: IssueDetail }) {
  return (
    <div className="admin-side">
      <h3>{heading}</h3>
      <p><strong>{issue.title}</strong></p>
      <p className="hint">{HOSTELS[issue.place.hostelCode].shortName}: {placeText(issue)}, {CATEGORY_LABELS[issue.category]}</p>
      <p className="hint">{count(issue.upvotes, 'upvote')}, {count(issue.evidence.length, 'attachment')}</p>
      <p><StatusBadge status={issue.status} /></p>
    </div>
  );
}

/** Both reports side by side, what will move, and the reasons it cannot be done. */
export function MergePreview({ from, into, onMerge }: { from: string; into: string; onMerge: () => Promise<void> }) {
  const source = useIssue(from);
  const target = useIssue(into);
  if (source.error) return <LoadProblem error={source.error} retry={() => void source.refetch()} />;
  if (target.error) return <LoadProblem error={target.error} retry={() => void target.refetch()} />;
  if (!source.data || !target.data) return <Skeleton rows={1} height={150} label="Loading both reports…" />;
  const problem = mergeProblem(source.data, target.data);
  return (
    <>
      <div className="admin-sides">
        <Side heading="Archived" issue={source.data} />
        <Side heading="Kept" issue={target.data} />
      </div>
      {problem ? <p className="problem" role="status">{problem}</p> : (
        <InlineConfirm className="primary admin-start" label="Merge the two reports" confirm="Merge the two reports" onConfirm={onMerge}
          question={<>{count(source.data.evidence.length, 'attachment')} and everyone who upvoted {from} move to {into}. {from} is archived. This cannot be undone.</>} />
      )}
    </>
  );
}
