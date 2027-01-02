import { ANONYMOUS_AUTHOR } from '@complaints/shared';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { Camera, CircleCheck, DoorClosed, EyeOff, LockKeyhole, Users } from 'lucide-react';
import { useCallback, useState } from 'react';
import { sessionStore, useSession } from '../../lib/session';
import { draftOwner } from '../report/outbox';
import { invalidateUserData, restoreSession } from './api';
import { DevRoleSwitcher } from './DevRoleSwitcher';
import { GoogleSignIn } from './GoogleSignIn';
import { roleLabel, startPage } from './roles';
import { DEV_SIGN_IN } from './scripts';
import '../../styles/auth.css';

const route = getRouteApi('/auth');

export function AuthPage() {
  const { redirect } = route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, ready } = useSession();
  // This browser knows who was here and the server did not answer, so they may well be signed in still.
  const unanswered = ready && !user && draftOwner() !== null;
  const [error, setError] = useState<string | null>(null);

  const onSignedIn = useCallback(() => {
    setError(null);
    void invalidateUserData(queryClient);
    const role = sessionStore.get().user?.role;
    void navigate({ href: redirect ?? (role ? startPage(role) : '/'), replace: true });
  }, [navigate, queryClient, redirect]);

  return (
    <div className="auth-page">
      <header className="auth-hero">
        <h1>Something broken in your hostel?</h1>
        <ol>
          <li><Camera size={24} aria-hidden="true" /><span><b>Report it</b> with a photo.</span></li>
          <li><Users size={24} aria-hidden="true" /><span><b>Others upvote it</b>, and it moves up.</span></li>
          <li><CircleCheck size={24} aria-hidden="true" /><span><b>Staff fix it.</b> You confirm it works.</span></li>
        </ol>
        <p>For residents and staff of 1.8K and Mega.</p>
      </header>
      <div className="auth-form">
        {user && (
          <div role="status" className="auth-status">
            <p>Signed in as <strong>{user.displayName}</strong> ({roleLabel(user.role)}).</p>
            <button type="button" className="primary" onClick={() => void navigate({ href: redirect ?? startPage(user.role) })}>Continue</button>
          </div>
        )}
        {unanswered && (
          <div role="status" className="auth-status">
            <p>The server could not be reached, so you may still be signed in. The app keeps trying.</p>
            <button type="button" onClick={restoreSession}>Try again now</button>
          </div>
        )}
        {redirect && !user && !unanswered && <p role="status" className="auth-status">{redirect.startsWith('/report') ? 'Sign in to send a report. You go straight back to it.' : 'Sign in to go on. You go straight back to where you were.'}</p>}
        <div className="auth-google-block">
          <h2>Sign in</h2>
          <GoogleSignIn onSignedIn={onSignedIn} onError={setError} />
          {DEV_SIGN_IN && <DevRoleSwitcher onSignedIn={onSignedIn} onError={setError} />}
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          <p className="hint">Use your <b>@student.nitw.ac.in</b> or <b>@nitw.ac.in</b> Google account. Other accounts are refused.</p>
        </div>
        <section className="auth-list" aria-labelledby="auth-private">
          <h2 id="auth-private">What stays private</h2>
          <ul>
            <li><EyeOff size={20} /><span><strong>You can hide your name.</strong> A hidden report shows “{ANONYMOUS_AUTHOR}”; which account sent it is kept apart, encrypted. Reports about your own room always carry it.</span></li>
            <li><DoorClosed size={20} /><span><strong>Your room number is not shown to other residents.</strong> They see only the floor.</span></li>
            <li><LockKeyhole size={20} /><span><strong>Your email address is not stored.</strong> Your account is recognised by a scrambled code made from it.</span></li>
          </ul>
          <p>This is a student project, not an official NITW service.</p>
          <p><Link to="/privacy">Privacy</Link> · <Link to="/help">Help</Link></p>
        </section>
      </div>
    </div>
  );
}
