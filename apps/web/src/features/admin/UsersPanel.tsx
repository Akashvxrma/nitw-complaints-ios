import type { AdminUser } from '@complaints/shared';
import { UserCog } from 'lucide-react';
import { useRef, useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { useSession } from '../../lib/session';
import { roleLabel } from '../auth/roles';
import { LoadProblem } from './LoadProblem';
import { useUserSearch } from './queries';
import { RoleForm } from './RoleForm';
import { scopeText } from './rules';

function UserRow({ user }: { user: AdminUser }) {
  const self = useSession().user?.id === user.id;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <li className="notice admin-row">
      <div>
        <h3>{user.displayName}</h3>
        <p className="facts"><span>{roleLabel(user.role)}</span><span className="hint">@{user.emailDomain}</span>{user.suspended && <span className="badge flag-bad">Suspended</span>}</p>
        {(user.role === 'RESOLVER' || user.role === 'WARDEN') && <p className="hint">{user.role === 'WARDEN' ? 'Runs' : 'Handles'} {scopeText(user.role, user.assignedHostels, user.assignedCategories)}</p>}
      </div>
      {self ? <p className="hint">This is you. Another admin has to change your role.</p> : <button ref={button} type="button" aria-expanded={open} aria-label={`Change role of ${user.displayName}`} onClick={() => setOpen(!open)}><UserCog size={16} />Change role</button>}
      {open && <RoleForm user={user} onClose={close} />}
    </li>
  );
}

/** Blocker 5: assign roles and staff scopes. Takes effect at the member's next sign-in refresh (within 15 min). */
export function UsersPanel() {
  const [q, setQ] = useState('');
  const search = useUserSearch(q);
  const users = search.data?.users ?? [];
  return (
    <section id="roles" className="stack" aria-labelledby="users-title">
      <h2 id="users-title">Find someone</h2>
      <p className="hint">Repair staff work on the kinds of problem you tick. Wardens run a whole hostel: residents, rooms, flags and every kind of problem. The admin can also give out roles. A change reaches the member within 15 minutes and is kept in the audit log.</p>
      <label>Find a member by name, or by full NITW address
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rao, or ee.office@nitw.ac.in" autoComplete="off" />
      </label>
      {search.error && <LoadProblem error={search.error} retry={() => void search.refetch()} />}
      {search.isLoading && <Skeleton rows={2} height={88} label="Looking for members…" />}
      {q.trim().length === 1 && <p className="hint">Type at least 2 characters.</p>}
      {search.isSuccess && q.trim().length >= 2 && !users.length && <EmptyState title="No member found">Check the spelling. Someone who has never signed in is not listed yet.</EmptyState>}
      <ul className="queue-list">{users.map((u) => <UserRow key={u.id} user={u} />)}</ul>
    </section>
  );
}
