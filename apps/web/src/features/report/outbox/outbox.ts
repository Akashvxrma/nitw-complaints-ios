// Send now, or queue and send when the network returns.
import type { CreatedIssue } from '@complaints/shared';
import { ApiError, userMessage } from '../../../lib/errors';
import { getDraft, listDrafts, removeDraft, saveDraft, type Draft } from './db';
import { AcceptedError, isOffline, isRetryable, isSignedOut, sendDraft } from './send';

export type Submitted = { status: 'sent'; issue: CreatedIssue } | { status: 'queued' };
type Deps = { send?: (draft: Draft) => Promise<CreatedIssue>; online?: () => boolean; now?: () => number };

const FIRST_WAIT_MS = 60_000;
const LONGEST_WAIT_MS = 60 * 60_000;

/** One tab at a time where the browser has locks: they share the one queue. */
function alone<T>(work: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks as LockManager | undefined;
  return Promise.resolve(locks ? locks.request('outbox-flush', work) : work());
}

export function createOutbox({ send = sendDraft, online = () => navigator.onLine, now = Date.now }: Deps = {}) {
  let drafts: Draft[] = [];
  let flushing: Promise<number> | null = null;
  // Each try uploads the photos again, so tries that fail come further and further apart.
  let failures = 0;
  let quietUntil = 0;
  let limited = false;
  const listeners = new Set<() => void>();

  async function reload() {
    drafts = await listDrafts();
    listeners.forEach((l) => l());
  }

  async function queue(draft: Draft): Promise<Submitted> {
    await saveDraft(draft);
    await reload();
    return { status: 'queued' };
  }

  async function submit(draft: Draft): Promise<Submitted> {
    if (!online()) return queue(draft);
    try {
      return { status: 'sent', issue: await send(draft) };
    } catch (error) {
      // A refusal (422, 429...) goes back to the form. Connectivity trouble is queued, and so is a session that ended:
      // the form closes for the sign-in page, and the report would be lost with it.
      if (isOffline(error) || isSignedOut(error)) return queue(draft);
      throw error;
    }
  }

  function backOff(error: unknown) {
    failures += 1;
    limited = error instanceof ApiError && error.status === 429;
    const wait = Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** (failures - 1));
    quietUntil = now() + Math.max(wait, error instanceof ApiError ? (error.retryAfterS ?? 0) * 1000 : 0);
  }

  function resume() {
    failures = 0;
    quietUntil = 0;
    limited = false;
  }

  /** Resolves to how many were sent. */
  async function drain(userId: string): Promise<number> {
    let sent = 0;
    await reload(); // another tab may have sent or discarded some
    for (const { draftId } of drafts) {
      if (!online()) break;
      // Read again: it can be discarded while the ones before it are on their way.
      const draft = await getDraft(draftId);
      if (!draft || draft.userId !== userId || draft.error) continue;
      try {
        await send(draft);
        await removeDraft(draftId);
        sent += 1;
        resume();
      } catch (error) {
        if (isRetryable(error)) {
          backOff(error);
          break;
        }
        if (error instanceof AcceptedError) {
          await removeDraft(draftId);
          sent += 1;
        } else if (error instanceof ApiError) {
          // Only the server can refuse a report. One discarded meanwhile does not come back.
          if (await getDraft(draftId)) await saveDraft({ ...draft, error: userMessage(error) });
        } else backOff(error); // A bot check that did not load, for one, is worth another go later.
      }
      await reload();
    }
    return sent;
  }

  return {
    submit,
    reload,
    /** Overlapping triggers share one pass, so a draft is never sent twice at once. Only the first is told how many were sent. */
    async flush(userId: string): Promise<number> {
      if (flushing) return flushing.then(() => 0);
      if (now() < quietUntil) return 0;
      flushing = alone(() => drain(userId)).finally(() => (flushing = null));
      return flushing;
    },
    /** The network is back, so there is no need to wait any longer, unless the server itself asked for it. */
    reconnected: () => void (limited || resume()),
    /** A wait the server asked of one person does not hold up the next. */
    newSender: resume,
    /** Clears a refusal, so the next pass sends the draft again. */
    async retry(draftId: string) {
      const draft = drafts.find((d) => d.draftId === draftId);
      if (!draft) return;
      await saveDraft({ ...draft, error: undefined });
      resume();
      await reload();
    },
    async discard(draftId: string) {
      await removeDraft(draftId);
      await reload();
    },
    snapshot: () => drafts,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
