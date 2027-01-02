// The app's single outbox, its sync triggers, and who a draft belongs to.
import { useMemo, useSyncExternalStore } from 'react';
import { lastHome, rememberHome } from '../../../lib/last-home';
import { sessionStore, useSession } from '../../../lib/session';
import { toast } from '../../../lib/toast';
import { restoreSession } from '../../auth/api';
import { createOutbox } from './outbox';
import { lastUserId, rememberUser, serverUnreachable } from './owner';

export const outbox = createOutbox();

/** The signed-in user, or the last one if the app was reloaded without a network. */
export const draftOwner = () => sessionStore.get().user?.id ?? (serverUnreachable() ? lastUserId() : null);

/** Only this person's: a shared computer may hold someone else's unsent reports. */
export function useDrafts() {
  const drafts = useSyncExternalStore(outbox.subscribe, outbox.snapshot);
  useSession(); // the owner follows the session
  const owner = draftOwner();
  return useMemo(() => drafts.filter((d) => d.userId === owner), [drafts, owner]);
}

/** The room reports are written from: the session's, or the last one known when the app was reloaded without a network. */
export const reportHome = () => sessionStore.get().user?.residence ?? (serverUnreachable() ? lastHome() : null);

let onSent = () => {};
const RETRY_MS = 60_000; // campus Wi-Fi can report "online" while nothing gets through

const quietly = (work: Promise<unknown>) => void work.catch(() => undefined); // retried on the next trigger

async function send(userId: string) {
  const sent = await outbox.flush(userId);
  if (!sent) return;
  toast(sent === 1 ? 'Your waiting report was sent' : `${sent} waiting reports were sent`);
  onSent();
}

function sync() {
  const user = sessionStore.get().user;
  if (user && navigator.onLine && outbox.snapshot().length) quietly(send(user.id));
  // The server did not answer when the app started: ask again, so nobody known here has to reload.
  else if (!user && navigator.onLine && draftOwner()) restoreSession();
}

export const retryDraft = (draftId: string) => quietly(outbox.retry(draftId).then(sync));

/** `sent` runs after reports went out by themselves, so the lists that show them can follow. */
export function startOutboxSync(sent: () => void) {
  onSent = sent;
  let userId: string | undefined;
  sessionStore.subscribe(() => {
    const user = sessionStore.get().user;
    if (user?.residence) rememberHome(user.residence);
    const next = user?.id;
    if (next === userId) return;
    userId = next;
    outbox.newSender();
    if (next) rememberUser(next);
    sync();
  });
  window.addEventListener('online', () => {
    outbox.reconnected();
    // After an offline reload there is no token yet; restoring the session triggers the flush above.
    if (sessionStore.get().user) sync();
    else restoreSession();
  });
  setInterval(sync, RETRY_MS);
  quietly(outbox.reload().then(sync));
}
