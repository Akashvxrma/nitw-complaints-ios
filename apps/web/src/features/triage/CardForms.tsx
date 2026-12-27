// The three expanding forms of a triage row. The API re-checks every rule.
import { CATEGORIES, CATEGORY_LABELS, MAX_PHOTOS, NOTE_PROOF_CATEGORIES, RESOLUTION_NOTE_MIN, SLA, TRANSFER_NOTE_MIN, type Category, type TriageItem } from '@complaints/shared';
import { useState, type FormEvent, type ReactNode } from 'react';
import { userMessage } from '../../lib/errors';
import { uploadAfter } from '../issue/upload-after';
import type { Action } from './queries';

export type Run = (action: Action) => Promise<void>;
type Props = { item: TriageItem; run: Run; onCancel: () => void };

type FrameProps = { title: string; hint: string; missing: string | null; submit: string; work: () => Promise<void>; onCancel: () => void; children: ReactNode };

/** What every form shares: what will happen, what is still needed, and a failure beside the button. */
function Frame({ title, hint, missing, submit, work, onCancel, children }: FrameProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    work().catch((error: unknown) => setProblem(userMessage(error))).finally(() => setBusy(false));
  };
  return (
    <form className="triage-form" aria-label={title} onSubmit={onSubmit}>
      <div><h4>{title}</h4><p className="hint">{hint}</p></div>
      <div className="triage-form-fields">{children}</div>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy || missing !== null}>{busy ? 'Saving…' : submit}</button>
        <button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button>
        {missing && <p className="hint">{missing}</p>}
      </div>
    </form>
  );
}

const today = () => new Date().toLocaleDateString('en-CA');

export function PartsForm({ item, run, onCancel }: Props) {
  const [date, setDate] = useState('');
  const [ref, setRef] = useState(item.externalTicketRef ?? '');
  const [note, setNote] = useState('');
  const newRef = ref.trim() && ref.trim() !== item.externalTicketRef ? ref.trim() : null;
  const work = () =>
    run({
      kind: 'ticket', publicId: item.publicId,
      input: {
        ...(newRef ? { externalTicketRef: newRef } : {}),
        ...(date ? { waitingParts: { eta: new Date(`${date}T23:59:00`).getTime(), note: note.trim() } } : {}),
      },
    });
  return (
    <Frame title="Waiting for parts" hint={`A parts date moves this to “Being checked” and pauses the deadline, for at most ${SLA.pauseCapDays} days in total.`}
      submit={date ? 'Pause for parts' : 'Save ticket number'} missing={date || newRef ? null : 'Add a date or a new ticket number.'} work={work} onCancel={onCancel}>
      <label>Parts expected on<input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {date && <label>What are you waiting for?<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>}
      <label>Department ticket number<input value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} /></label>
    </Frame>
  );
}

export function ReassignForm({ item, run, onCancel }: Props) {
  const [category, setCategory] = useState<Category>(item.category);
  const [note, setNote] = useState('');
  const missing = category === item.category ? 'Choose another kind of problem.' : note.trim().length < TRANSFER_NOTE_MIN ? `Say why, in at least ${TRANSFER_NOTE_MIN} characters.` : null;
  return (
    <Frame title="Reassign" hint="It moves to the staff who handle that kind of problem, and may leave your queue."
      submit="Reassign" missing={missing} onCancel={onCancel}
      work={() => run({ kind: 'reassign', publicId: item.publicId, input: { category, note: note.trim() } })}>
      <label>Kind of problem
        <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </select>
      </label>
      <label>Why<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
    </Frame>
  );
}

export function ResolveForm({ item, run, onCancel }: Props) {
  const [photos, setPhotos] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const open = item.status === 'Open';
  const noteProof = NOTE_PROOF_CATEGORIES.includes(item.category);
  const noted = note.trim().length >= RESOLUTION_NOTE_MIN;
  const missing = !photos.length && !(noteProof && noted)
    ? (noteProof ? `Add a photo, or a note of at least ${RESOLUTION_NOTE_MIN} characters.` : 'Add a photo of the finished work.')
    : open && !noted ? `Say what you fixed, in at least ${RESOLUTION_NOTE_MIN} characters.` : null;
  const work = async () => {
    const afterMedia = await uploadAfter(photos);
    await run({ kind: 'status', publicId: item.publicId, input: { to: 'Resolved', note: note.trim(), instantFix: open, afterMedia, emergencyOverride: false } });
  };
  return (
    <Frame title="Mark fixed" hint="Residents see your photo and note, and can say if it is still broken." submit="Mark fixed" missing={missing} work={work} onCancel={onCancel}>
      <label>Photo of the finished work{noteProof ? ' (or a note)' : ''}
        <input type="file" accept="image/*" capture="environment" multiple onChange={(e) => setPhotos([...(e.target.files ?? [])].slice(0, MAX_PHOTOS))} />
      </label>
      <label>What you did{open || noteProof ? '' : ' (optional)'}
        <input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      </label>
    </Frame>
  );
}
