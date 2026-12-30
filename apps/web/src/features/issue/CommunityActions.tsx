import { DISPUTE_NOTE_MIN, disputeOpen, type IssueDetail } from '@complaints/shared';
import { MessageSquarePlus } from 'lucide-react';
import { useState } from 'react';
import { userMessage } from '../../lib/errors';
import { CommunityButtons } from './CommunityButtons';
import { canAddDetail, type Community } from './useCommunity';

/** Where the community stands, in words. */
function standing(issue: IssueDetail, act: Community['act']): string {
  const { viewer } = issue;
  if (act === 'verify') return disputeOpen(issue.resolvedAt) ? 'Is it actually fixed? Your answer counts once per repair.' : 'Did the repair hold? If it broke again, file a new report.';
  if (issue.status === 'Resolved' && viewer) {
    return `${viewer.hasVoted ? 'You answered whether this is fixed.' : 'Residents who did not repair it can say whether it is fixed.'} ${issue.verifiedCount} said yes, ${issue.disputedCount} said no.`;
  }
  if (viewer?.isCreator) return 'You reported this. Upvotes from others move it up the staff’s list.';
  if (viewer?.hasUpvoted) return 'You are counted among the affected. Add a detail if staff should know more.';
  if (act === 'upvote') return 'Affected too? Upvotes move a report up the staff’s list.';
  return issue.upvotes === 1 ? '1 resident is affected.' : `${issue.upvotes} residents are affected.`;
}

type Props = { issue: IssueDetail; community: Community; /** The phone's pinned bar shows the buttons instead. */ barred: boolean };

/** Upvote, add a detail, and FR-16's check of a repair, offered only when the API says the viewer may. */
export function CommunityActions({ issue, community: c, barred }: Props) {
  return (
    <section className="community" aria-label="Residents">
      <p>{standing(issue, c.act)}</p>
      {!barred && <CommunityButtons issue={issue} community={c} />}
      {canAddDetail(issue) && c.form !== 'detail' && <button type="button" className="ghost" onClick={() => c.setForm('detail')}><MessageSquarePlus size={18} />Add a detail</button>}
      {c.form === 'detail' && <NoteForm key="detail" community={c} label="What should staff know?" hint="For example when it happens, or what you tried." min={3} submit="Add the detail" onSend={c.addDetail} />}
      {c.act === 'verify' && c.form === 'dispute' && <NoteForm key="dispute" community={c} label="What is still wrong?" hint={`Say it in at least ${DISPUTE_NOTE_MIN} characters, so staff know what to look for.`} min={DISPUTE_NOTE_MIN} submit="Report still broken" onSend={c.dispute} />}
      {c.error && <p className="problem" role="alert">{userMessage(c.error)}</p>}
    </section>
  );
}

type FormProps = { community: Community; label: string; hint: string; min: number; submit: string; onSend: (note: string) => void };

function NoteForm({ community: c, label, hint, min, submit, onSend }: FormProps) {
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const short = note.trim().length < min;
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      if (short) return setTried(true);
      onSend(note.trim());
    }}>
      <label>{label}
        {/* Focus brings the form into view: on phones it opens from the pinned bar, which can be far from here. */}
        <textarea autoFocus rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} required aria-invalid={tried && short} aria-describedby="note-hint" />
      </label>
      <p id="note-hint" role={tried && short ? 'alert' : undefined} className={tried && short ? 'problem' : 'hint'}>{hint}</p>
      <label className="check"><input type="checkbox" checked={c.anonymous} disabled={c.named} aria-describedby={c.named ? 'named-hint' : undefined} onChange={(e) => c.setAnonymous(e.target.checked)} />Hide my name</label>
      {c.named && <p id="named-hint" className="hint">Nothing said about a bedroom can be anonymous, because few people would know it.</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={c.busy}>{c.busy ? 'Sending…' : submit}</button>
        <button type="button" className="ghost" onClick={() => c.setForm(null)}>Cancel</button>
      </div>
    </form>
  );
}
