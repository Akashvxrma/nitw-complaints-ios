import type { Residence } from '@complaints/shared';
import { fullLabel, HOSTELS } from '@complaints/shared/hostels';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { userMessage } from '../../lib/errors';
import { randomId } from '../../lib/id';
import { sessionStore } from '../../lib/session';
import { toast } from '../../lib/toast';
import { publicLabel, refusal } from '../places/rules';
import { upvoteExisting, useDuplicates } from './duplicates';
import { useEvidence } from './evidence';
import { EMPTY_FORM, isHidden, placeOf, type Form } from './form';
import { NO_MEDIA, type Media } from './media/capture';
import { draftOwner, outbox } from './outbox';
import type { Submitted } from './outbox/outbox';
import type { ReportSearch } from './search';

export type Step = 0 | 1 | 2;

export function useReport(prefill: ReportSearch, home: Residence) {
  const refused = prefill.place ? refusal(prefill.place, home) : null;
  const [step, setStep] = useState<Step>(0);
  const [media, setMedia] = useState<Media>(NO_MEDIA);
  const [confirmed, setConfirmed] = useState(false);
  const [form, setForm] = useState<Form>({ ...EMPTY_FORM, placeId: refused ? null : (prefill.place ?? null), category: prefill.category ?? null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Submitted | null>(null);
  // Stable until a send succeeds, so retries are recognised as the same report.
  const draftId = useRef(randomId());
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const place = placeOf(form);
  const label = place && (place.id === home.placeId ? `Room ${home.roomLabel}` : fullLabel(place));
  // Burned into the picture for everyone to see, so a bedroom stops at its floor there too.
  const rendered = useEvidence(media, place ? { hostel: HOSTELS[place.hostelCode].shortName, place: publicLabel(place) } : null, step === 2);
  const evidence = rendered === 'failed' ? null : rendered;
  const hasMedia = media.photos.length > 0 || media.video !== null;

  // FR-11: a likely duplicate must be answered (upvote, or "different problem") before a new report is filed.
  const navigate = useNavigate();
  const client = useQueryClient();
  const dupes = useDuplicates(form);
  const dupeKey = `${form.placeId}|${form.category}`;
  const [separateFor, setSeparateFor] = useState<string | null>(null);
  const [upvoting, setUpvoting] = useState<string | null>(null);
  const candidates = step === 2 && separateFor !== dupeKey ? (dupes.data ?? []) : [];
  const preparing = hasMedia && !rendered;
  /** Set once leaving is right: the report was answered by another one. */
  const leaving = useRef(false);
  const dirty = hasMedia || !!form.title.trim() || !!form.description.trim();
  const refreshLists = () => {
    for (const key of ['feed', 'live', 'metrics', 'my-reports', 'duplicates']) void client.invalidateQueries({ queryKey: [key] });
  };

  async function upvote(publicId: string) {
    setUpvoting(publicId);
    setError(null);
    try {
      await upvoteExisting(publicId);
      setMedia(NO_MEDIA);
      refreshLists();
      leaving.current = true;
      toast('Upvoted. Your own report was not sent.');
      void navigate({ to: '/i/$issueId', params: { issueId: publicId } });
    } catch (err) {
      setError(userMessage(err));
    } finally {
      setUpvoting(null);
    }
  }

  async function submit() {
    const userId = draftOwner();
    const { placeId, category, title, description, severity, spotNote, aiAnalysisId } = form;
    if (!userId) return setError('Sign in to send this report.');
    if (!placeId || !category) return;
    if (rendered === 'failed') return setError('Your photos could not be prepared. Go back, remove them and add them again.');
    setBusy(true);
    setError(null);
    try {
      const fields = { placeId, category, title: title.trim(), description: description.trim(), severity, isPseudonymous: isHidden(form), spotNote: spotNote.trim(), ...(aiAnalysisId ? { aiAnalysisId } : {}) };
      const files = (evidence ?? []).map((e) => e.file);
      const sent = await outbox.submit({ draftId: draftId.current, userId, createdAt: Date.now(), fields, files });
      // The session ended meanwhile, and the sign-in page has taken the place of this one.
      if (sent.status === 'queued' && navigator.onLine && sessionStore.get().user?.id !== userId) toast('Your report is saved on this device. It is sent once you sign in again.');
      setResult(sent);
      setMedia(NO_MEDIA); // the sent or queued copy is the only one that should remain
      refreshLists();
    } catch (err) {
      setError(userMessage(err));
    } finally {
      setBusy(false);
    }
  }

  /** A suggestion describes particular pictures; changing them detaches it. */
  function changeMedia(next: Media) {
    setMedia(next);
    set({ aiAnalysisId: null });
  }

  function reset() {
    draftId.current = randomId();
    setForm(EMPTY_FORM);
    setConfirmed(false);
    setResult(null);
    setStep(0);
  }

  return {
    home, notice: refused, step, setStep, media, setMedia: changeMedia, confirmed, setConfirmed, form, set, place, label, evidence, hasMedia, preparing, dirty, leaving, busy, error, result, submit, reset,
    duplicates: { candidates, upvoting, upvote, separate: () => setSeparateFor(dupeKey) },
  };
}
