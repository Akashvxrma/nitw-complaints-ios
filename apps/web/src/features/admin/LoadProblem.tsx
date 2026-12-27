import { userMessage } from '../../lib/errors';

/** A failed read inside a console section: the rest of the page keeps working. */
export function LoadProblem({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="empty queue-empty" role="alert">
      <p className="problem">{userMessage(error)}</p>
      <button type="button" onClick={retry}>Retry</button>
    </div>
  );
}
