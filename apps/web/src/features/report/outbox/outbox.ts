// Send now, or queue and send when the network returns.
import type { CreatedIssue } from '@complaints/shared';
import { ApiError, userMessage } from '../../../lib/errors';
import { listDrafts, removeDraft, saveDraft, type Draft } from './db';
import { AcceptedError, isOffline, isRetryable, sendDraft } from './send';

export type Submitted = { status: 'sent'; issue: CreatedIssue } | { status: 'queued' };
type Deps = { send?: (draft: Draft) => Promise<CreatedIssue>; online?: () => boolean };

export function createOutbox({ send = sendDraft, online = () => navigator.onLine }: Deps = {}) {
  let drafts: Draft[] = [];
  let flushing: Promise<void> | null = null;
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
      // A refusal (422, 429...) goes back to the form; only connectivity trouble is queued.
      if (isOffline(error)) return queue(draft);
      throw error;
    }
  }

  async function drain(userId: string) {
    for (const draft of await listDrafts()) {
      if (!online()) return;
      if (draft.userId !== userId || draft.error) continue;
      try {
        await send(draft);
        await removeDraft(draft.draftId);
      } catch (error) {
        if (isRetryable(error)) return;
        if (error instanceof AcceptedError) await removeDraft(draft.draftId);
        // Only the server can refuse a report. A bot check that did not load, for one, is worth another go later.
        else if (error instanceof ApiError) await saveDraft({ ...draft, error: userMessage(error) });
      }
      await reload();
    }
  }

  return {
    submit,
    reload,
    /** Overlapping triggers share one pass, so a draft is never sent twice at once. */
    flush(userId: string): Promise<void> {
      flushing ??= drain(userId).finally(() => (flushing = null));
      return flushing;
    },
    /** Clears a refusal, so the next pass sends the draft again. */
    async retry(draftId: string) {
      const draft = drafts.find((d) => d.draftId === draftId);
      if (!draft) return;
      await saveDraft({ ...draft, error: undefined });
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
