import { isPublicId } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { ArrowUpDown } from 'lucide-react';
import { useRef, useState } from 'react';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { MergePreview } from './MergePreview';
import { useMerge } from './queries';

/** FR-13: B (the duplicate) goes into A (the canonical issue). Both are shown before anything can be merged. */
export function MergeForm() {
  const merge = useMerge();
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const from = source.trim().toUpperCase();
  const into = target.trim().toUpperCase();
  const typed = (value: string) => value !== '' && !isPublicId(value);
  const hint = typed(from) || typed(into) ? 'Copy the whole number from the top of the report: NITW, the hostel, then a code.' : from && from === into ? 'Give two different report numbers.' : 'Fill in both numbers to see what will happen.';

  const run = async () => {
    const done = await merge.mutateAsync({ sourcePublicId: from, targetPublicId: into, note: '' });
    toast(`${done.sourcePublicId} merged into ${done.targetPublicId}`);
    heading.current?.focus(); // the preview, and the button that was pressed, are about to go
    setSource('');
    setTarget('');
  };

  return (
    <section id="merge" className="panel" aria-labelledby="merge-title">
      <h2 id="merge-title" ref={heading} tabIndex={-1}>Merge duplicates</h2>
      <p className="hint">For two reports of the same problem. One is kept; the other is archived and its page leads to it.</p>
      <div className="admin-fields">
        <label>Duplicate, to be archived<input value={source} onChange={(e) => setSource(e.target.value)} placeholder="NITW-…" autoComplete="off" spellCheck={false} aria-invalid={typed(from)} /></label>
        <label>Report to keep<input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="NITW-…" autoComplete="off" spellCheck={false} aria-invalid={typed(into)} /></label>
      </div>
      {(source || target) && <button type="button" className="ghost admin-start" onClick={() => { setSource(target); setTarget(source); }}><ArrowUpDown size={16} />Swap the two</button>}
      {isPublicId(from) && isPublicId(into) && from !== into
        ? <MergePreview key={`${from} ${into}`} from={from} into={into} onMerge={run} />
        : <p className="hint" role="status">{hint}</p>}
      {merge.error && <p className="problem" role="alert">{userMessage(merge.error)}</p>}
      {merge.data && !source && !target && (
        <p role="status">
          {merge.data.sourcePublicId} is now part of <Link to="/i/$issueId" params={{ issueId: merge.data.targetPublicId }}>{merge.data.targetPublicId}</Link>, with {merge.data.observationCount} upvote{merge.data.observationCount === 1 ? '' : 's'} in all.
        </p>
      )}
    </section>
  );
}
