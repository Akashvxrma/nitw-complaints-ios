import { TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { userMessage } from '../../lib/errors';
import { isNative } from '../../native/platform';
import { signInWithGoogle } from './api';
import { NativeGoogleSignIn } from './NativeGoogleSignIn';
import { DEV_SIGN_IN, GOOGLE_CLIENT_ID, GOOGLE_SRC, loadScript, TURNSTILE_SITE_KEY, TURNSTILE_SRC } from './scripts';

const CHECK_TIMEOUT_MS = 20_000;
type Props = { onSignedIn: () => void; onError: (message: string) => void };

export function GoogleSignIn(props: Props) {
  return isNative ? <NativeGoogleSignIn {...props} /> : <WebGoogleSignIn {...props} />;
}

/** Google Identity Services button, gated by a Turnstile token when a site key is configured. */
function WebGoogleSignIn({ onSignedIn, onError }: Props) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const challengeRef = useRef<HTMLDivElement>(null);
  const turnstileToken = useRef<string | undefined>(undefined);
  const onToken = useRef<(() => void) | null>(null);
  const widgetId = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // Raised by "Try again": a script that did not load is asked for once more.
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const clientId = GOOGLE_CLIENT_ID;
    let live = true;
    const loads = [loadScript(GOOGLE_SRC), TURNSTILE_SITE_KEY ? loadScript(TURNSTILE_SRC) : Promise.resolve()];
    Promise.all(loads)
      .then(() => {
        if (!live || !buttonRef.current || !window.google) return;
        if (TURNSTILE_SITE_KEY && challengeRef.current && window.turnstile) {
          widgetId.current = window.turnstile.render(challengeRef.current, {
            sitekey: TURNSTILE_SITE_KEY,
            theme: 'auto',
            callback: (token) => {
              turnstileToken.current = token;
              onToken.current?.();
            },
            'expired-callback': () => (turnstileToken.current = undefined),
          });
        }
        window.google.accounts.id.initialize({
          client_id: clientId,
          ux_mode: 'popup',
          callback: ({ credential }) => {
            setBusy(true);
            // Google can be quicker than the bot check on a slow connection, and the API refuses a sign-in without one.
            const checked = new Promise<void>((resolve, reject) => {
              if (!TURNSTILE_SITE_KEY || turnstileToken.current) return resolve();
              onToken.current = resolve;
              setTimeout(() => reject(new Error('The bot check did not finish. Check your connection and try again.')), CHECK_TIMEOUT_MS);
            });
            checked
              .then(() => signInWithGoogle(credential, turnstileToken.current))
              .then(onSignedIn)
              .catch((err: unknown) => onError(userMessage(err)))
              .finally(() => {
                setBusy(false);
                onToken.current = null;
                // Turnstile tokens are single use.
                turnstileToken.current = undefined;
                if (widgetId.current) window.turnstile?.reset(widgetId.current);
              });
          },
        });
        window.google.accounts.id.renderButton(buttonRef.current, { theme: 'filled_black', size: 'large', text: 'signin_with', width: 280 });
        setReady(true);
      })
      .catch((err: unknown) => {
        if (!live) return;
        setFailed(true);
        onError(userMessage(err));
      });
    return () => {
      live = false;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [onSignedIn, onError, attempt]);

  // On a developer's or demonstration computer the sample accounts below stand in for it.
  if (!GOOGLE_CLIENT_ID) return DEV_SIGN_IN ? null : <p className="offline-note"><TriangleAlert size={18} />Google sign-in is not configured (VITE_GOOGLE_CLIENT_ID).</p>;
  return (
    <div className="auth-google" aria-busy={!ready}>
      <div ref={challengeRef} />
      <div ref={buttonRef} />
      {busy && <p role="status">Signing you in…</p>}
      {failed && <button type="button" onClick={() => { onError(''); setFailed(false); setAttempt((n) => n + 1); }}>Try again</button>}
    </div>
  );
}
