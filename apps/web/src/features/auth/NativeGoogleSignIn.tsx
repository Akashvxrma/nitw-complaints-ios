import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { userMessage } from '../../lib/errors';
import { nativeGoogleIdToken, nativeGoogleReady } from '../../native/google';
import { publicUrl } from '../../native/links';
import { botCheckRuns, getTurnstileToken } from '../report/outbox/turnstile';
import { signInWithGoogle } from './api';
import { DEV_SIGN_IN } from './scripts';

type Props = { onSignedIn: () => void; onError: (message: string) => void };

/** The app's button: the phone's own Google sheet, then the same check of the token by the API. */
export function NativeGoogleSignIn({ onSignedIn, onError }: Props) {
  const [busy, setBusy] = useState(false);

  if (!nativeGoogleReady()) return DEV_SIGN_IN ? null : <p className="offline-note"><TriangleAlert size={18} />Google sign-in is not configured in this app.</p>;
  if (!botCheckRuns()) {
    const website = publicUrl('/auth');
    return (
      <div className="offline-note" role="status">
        <TriangleAlert size={18} />
        <p>Signing in needs a bot check that cannot run in this app yet. {website ? <a href={website} target="_blank" rel="noreferrer">Use the website</a> : 'Use the website'} for now.</p>
      </div>
    );
  }

  async function signIn() {
    setBusy(true);
    try {
      const idToken = await nativeGoogleIdToken();
      if (!idToken) return;
      await signInWithGoogle(idToken, await getTurnstileToken());
      onSignedIn();
    } catch (error) {
      onError(userMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <button type="button" className="primary" disabled={busy} onClick={() => void signIn()}>{busy ? 'Signing in…' : 'Sign in with Google'}</button>;
}
