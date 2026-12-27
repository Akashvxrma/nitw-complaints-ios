import type { DuplicateCandidate } from '@complaints/shared';
import { ChevronUp, Copy, ExternalLink, ImageOff } from 'lucide-react';
import { STATUS_WORDS } from '../../components/status-words';
import { ApiImage } from '../../native/media';
import { isNative } from '../../native/platform';

type Props = { candidates: DuplicateCandidate[]; busy: string | null; onUpvote: (publicId: string) => void; onSeparate: () => void };

const age = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const daysAgo = (t: number) => age.format(-Math.round((Date.now() - t) / 86_400_000), 'day');

/** FR-11: up to 3 likely duplicates. Filing still needs an explicit "different problem" choice. */
export function DuplicateBanner({ candidates, busy, onUpvote, onSeparate }: Props) {
  return (
    <section id="dupes" className="dupes" aria-labelledby="dupes-title" tabIndex={-1}>
      <h2 id="dupes-title"><Copy size={18} aria-hidden="true" />Already reported?</h2>
      <p className="hint">If it is the same problem, upvote it. One report with many upvotes is fixed sooner than several with none.</p>
      <ul>
        {candidates.map((c) => (
          <li key={c.publicId}>
            {c.thumbnailUrl ? <ApiImage path={c.thumbnailUrl} alt="" width={64} height={64} /> : <span className="dupe-blank" aria-hidden="true"><ImageOff size={22} /></span>}
            <div>
              <strong>{c.title}</strong>
              <span>{c.match === 'same_place' ? 'Same place' : 'Same floor'}: {c.placeLabel}</span>
              <span className="hint">{STATUS_WORDS[c.status]}, reported {daysAgo(c.createdAt)}, {c.upvotes} upvote{c.upvotes === 1 ? '' : 's'}</span>
              <div className="dupe-actions">
                <button type="button" className="soft" disabled={busy !== null || c.hasUpvoted} onClick={() => onUpvote(c.publicId)}>
                  <ChevronUp size={18} />{c.hasUpvoted ? 'You upvoted this' : busy === c.publicId ? 'Upvoting…' : 'Upvote it instead'}
                </button>
                {/* A new tab keeps this draft intact. The app has no tabs: there the link would reload it and lose the draft. */}
                {!isNative && <a className="button ghost" href={`/i/${c.publicId}`} target="_blank" rel="noopener"><ExternalLink size={16} />Look at it</a>}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onSeparate}>Mine is a different problem</button>
    </section>
  );
}
