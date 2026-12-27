import { USER_ROLES, type UserRole } from '@complaints/shared';
import { ChevronDown, FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../lib/errors';
import { roleLabel } from './roles';
import { devSignIn } from './api';

/** Two students: one who lives in a room, and one who still has to register. */
const LOGINS: { label: string; role: UserRole; registered?: boolean }[] = [
  { label: 'Student with a room', role: 'STUDENT', registered: true },
  { label: 'New student', role: 'STUDENT' },
  ...USER_ROLES.filter((role) => role !== 'STUDENT').map((role) => ({ label: roleLabel(role), role })),
];

type Props = { onSignedIn: () => void; onError: (message: string) => void };

/** Development, and debug builds of the app (DEV_SIGN_IN). The API also 404s unless DEV_AUTH_BYPASS=true. */
export function DevRoleSwitcher({ onSignedIn, onError }: Props) {
  const [busy, setBusy] = useState<string | null>(null);

  const pick = ({ label, ...login }: (typeof LOGINS)[number]) => {
    setBusy(label);
    devSignIn(login)
      .then(onSignedIn)
      .catch((err: unknown) =>
        onError(err instanceof ApiError && err.status === 404 ? 'Dev login is off. Set DEV_AUTH_BYPASS=true for the local API.' : String((err as Error).message)),
      )
      .finally(() => setBusy(null));
  };

  return (
    <section className="auth-dev" aria-labelledby="dev-login">
      <details open>
        <summary>
          <FlaskConical size={16} />
          <h2 id="dev-login">Try it as</h2>
          <ChevronDown size={16} className="auth-chevron" />
        </summary>
        <p className="hint">A demonstration with sample data. Residents and staff will use their NITW Google account.</p>
        <div className="auth-roles">
          {LOGINS.map((login) => (
            <button key={login.label} type="button" disabled={busy !== null} onClick={() => pick(login)}>
              {busy === login.label ? 'Signing in…' : login.label}
            </button>
          ))}
        </div>
      </details>
    </section>
  );
}
