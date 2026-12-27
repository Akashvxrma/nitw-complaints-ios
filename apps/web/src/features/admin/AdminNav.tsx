import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { useSession } from '../../lib/session';
import '../../styles/admin.css';

type Props = { titleId: string; title: string; lead: string; children: ReactNode };

/** The frame of the Manage pages. A warden has the first two; roles and contacts are the admin's alone. */
export function AdminLayout({ titleId, title, lead, children }: Props) {
  const admin = useSession().user?.role === 'ADMIN';
  return (
    <section className="queue-page admin" aria-labelledby={titleId}>
      <nav className="admin-tabs" aria-label="Manage">
        <Link to="/admin" activeOptions={{ exact: true }}>Residents and rooms</Link>
        <Link to="/admin/complaints">Flags and duplicates</Link>
        {admin && <Link to="/admin/roles">Roles</Link>}
        {admin && <Link to="/admin/contacts">Contacts</Link>}
      </nav>
      <PageHeader id={titleId} title={title} lead={lead} />
      <div className="admin-sections">{children}</div>
    </section>
  );
}
