import { ARCHIVE_REASONS, CATEGORY_LABELS, SUSPEND_MAX_DAYS, isVideoType, type ArchiveReason, type FlagReason, type ModerateInput, type ModerationItem } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { ChevronDown, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { STATUS_WORDS } from '../../components/status-words';
import { apiBaseUrl } from '../../lib/api-client';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { InlineConfirm } from './InlineConfirm';
import { useModerate } from './queries';
import { ARCHIVE_WORDS, FLAG_WORDS } from './rules';

const NOTE_MIN = 5;
const dayWords = (d: number) => (d === 1 ? '1 day' : `${d} days`);

/** One flagged report: why it was flagged, what it shows, then the decision. */
export function ModerationCard({ item, leaving }: { item: ModerationItem; leaving: (id: string | null) => void }) {
  const moderate = useModerate(item.publicId);
  const [shown, setShown] = useState(false);
  const [reason, setReason] = useState<ArchiveReason>('SPAM');
  const [note, setNote] = useState('');
  const [days, setDays] = useState(3);
  const text = note.trim();
  const hidden = item.moderationState === 'flagged';
  const why = Object.entries(item.reasons).map(([r, n]) => `${FLAG_WORDS[r as FlagReason]} (${n})`).join(', ');

  const decide = async (input: ModerateInput, done: string) => {
    if (input.action !== 'suspend') leaving(item.publicId);
    try {
      await moderate.mutateAsync(input);
      toast(done);
    } catch (error) {
      leaving(null);
      throw error; // shown below from the mutation
    }
  };

  return (
    <li className="notice admin-flag" data-row={item.publicId} tabIndex={-1}>
      <h3><Link to="/i/$issueId" params={{ issueId: item.publicId }}>{item.title}</Link></h3>
      <p className="facts hint">
        <span className="mono">{item.publicId}</span><span>{HOSTELS[item.hostelCode].shortName}</span><span>{CATEGORY_LABELS[item.category]}</span><span>{STATUS_WORDS[item.status]}</span>
      </p>
      <p className="admin-why">
        <span className={`badge ${hidden ? 'flag-warn' : ''}`}>{hidden ? <EyeOff size={14} /> : <Eye size={14} />}{hidden ? 'Photos hidden' : 'Still visible to everyone'}</span>
        <span><b>{item.flagCount} {item.flagCount === 1 ? 'flag' : 'flags'}:</b> {why}</span>
      </p>
      {item.description && <p>{item.description}</p>}
      {item.notes.length > 0 && <ul className="admin-notes" aria-label="What the people who flagged it said">{item.notes.map((n, i) => <li key={i}>“{n}”</li>)}</ul>}
      {item.evidence.length > 0 && (
        <button type="button" className="admin-start" aria-expanded={shown} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff size={16} /> : <Eye size={16} />}{shown ? 'Hide' : 'Reveal'} {item.evidence.length} {item.evidence.length === 1 ? 'attachment' : 'attachments'}
        </button>
      )}
      {shown && (
        <div className="admin-media">
          {item.evidence.map((e) =>
            isVideoType(e.mediaType)
              ? <video key={e.url} src={new URL(e.url, apiBaseUrl).href} controls preload="metadata" />
              : <img key={e.url} src={new URL(e.url, apiBaseUrl).href} alt={`${e.phase} evidence`} />,
          )}
        </div>
      )}
      <label>Your note (kept on record)<textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="admin-acts">
        <div>
          <p className="hint">Nothing wrong with it: residents see it again.</p>
          <button type="button" disabled={moderate.isPending} onClick={() => void decide({ action: 'restore', note: text }, `${item.publicId} restored`).catch(() => undefined)}><RotateCcw size={16} />Restore</button>
        </div>
        <div>
          <label>Take it down because it is
            <select value={reason} disabled={moderate.isPending} onChange={(e) => setReason(e.target.value as ArchiveReason)}>
              {ARCHIVE_REASONS.map((r) => <option key={r} value={r}>{ARCHIVE_WORDS[r]}</option>)}
            </select>
          </label>
          <InlineConfirm label="Reject" confirm="Reject report" disabled={moderate.isPending}
            question={`Reject as ${ARCHIVE_WORDS[reason]}? Residents no longer see it and it is archived. It cannot be restored from here.`}
            onConfirm={() => decide({ action: 'reject', reasonCode: reason, note: text }, `${item.publicId} rejected`)} />
        </div>
      </div>
      {item.isPseudonymous ? <p className="hint">Anonymous report: its author cannot be suspended from here.</p> : (
        <details className="fold">
          <summary>Suspend the author<ChevronDown size={16} aria-hidden="true" /></summary>
          <div className="admin-suspend">
            <label>For
              <select value={days} disabled={moderate.isPending} onChange={(e) => setDays(Number(e.target.value))}>
                {[1, 3, 7, SUSPEND_MAX_DAYS].map((d) => <option key={d} value={d}>{dayWords(d)}</option>)}
              </select>
            </label>
            <InlineConfirm label="Suspend author" confirm="Suspend author" disabled={moderate.isPending || text.length < NOTE_MIN}
              question={`Suspend the author for ${dayWords(days)}? They cannot post until then. The report itself still needs a decision.`}
              onConfirm={() => decide({ action: 'suspend', days, note: text }, `Author suspended for ${dayWords(days)}`)} />
            {text.length < NOTE_MIN && <p className="hint">Write a note of at least {NOTE_MIN} characters first.</p>}
          </div>
        </details>
      )}
      {moderate.error && <p className="problem" role="alert">{userMessage(moderate.error)}</p>}
    </li>
  );
}
