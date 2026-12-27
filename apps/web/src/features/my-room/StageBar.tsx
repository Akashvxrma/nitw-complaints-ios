import type { MyIssue } from '@complaints/shared';
import { STATUS_WORDS } from '../../components/status-words';

/** How far along: one bar for each of the three stages reached. Archived reports have none. */
export function StageBar({ steps, status }: { steps: number; status: MyIssue['status'] }) {
  if (!steps) return null;
  return (
    <span className="mine-steps" role="img" aria-label={`${STATUS_WORDS[status]}, stage ${steps} of 3`}>
      {[1, 2, 3].map((n) => <i key={n} data-done={n <= steps} />)}
    </span>
  );
}
