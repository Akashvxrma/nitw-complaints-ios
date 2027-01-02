import { CloudOff, RotateCw, Trash2 } from 'lucide-react';
import { outbox, retryDraft, useDrafts } from './outbox';
import { useOnline } from './useOnline';

export function QueuedDrafts() {
  const drafts = useDrafts();
  const online = useOnline();
  const offline = !online && <p className="offline-note" role="status"><CloudOff size={18} />You are offline. A report you file now is saved here and sent later.</p>;
  if (!drafts.length) return offline || null;
  return (
    <>
      {offline}
      <section className="queued" aria-label="Reports waiting to be sent">
        <h3>
          <CloudOff size={16} />{drafts.length} waiting to be sent
        </h3>
        <ul>
          {drafts.map((d) => (
            <li key={d.draftId}>
              <span>
                {d.fields.title}
                {d.error && <em className="problem"> Not accepted: {d.error}</em>}
              </span>
              {d.error && <button type="button" className="ghost" onClick={() => retryDraft(d.draftId)}><RotateCw size={16} />Try again</button>}
              <button type="button" className="ghost" onClick={() => void outbox.discard(d.draftId)}>
                <Trash2 size={16} />Discard
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
