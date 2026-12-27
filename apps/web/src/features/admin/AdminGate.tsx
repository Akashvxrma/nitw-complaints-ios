import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useSession } from '../../lib/session';
import { isManager } from '../auth/roles';

/** Hides these pages from everyone else; the API enforces the role on every call. */
export function AdminGate({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
  const role = useSession().user?.role;
  if (adminOnly ? role === 'ADMIN' : isManager(role)) return children;
  return (
    <div className="page-state">
      <h1>{adminOnly ? 'This page is for the admin' : 'This page is for wardens'}</h1>
      <p>{adminOnly ? 'Only the admin gives out roles and edits contacts.' : 'Wardens and the admin manage residents, rooms and flagged reports here.'}</p>
      <Link to={isManager(role) ? '/admin' : '/'} className="button primary">Go back</Link>
    </div>
  );
}
