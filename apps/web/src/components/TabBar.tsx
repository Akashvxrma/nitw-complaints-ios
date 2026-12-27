import type { SessionUser } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { Camera } from 'lucide-react';
import { canReport, tabsFor, type Page } from './nav';

type Props = { user: SessionUser | null; queued: number; unread: number };

/** Phones only: up to five pages under the thumb, with Report in the middle for residents. */
export function TabBar({ user, queued, unread }: Props) {
  const tabs = tabsFor(user);
  if (tabs.length < 2) return null;
  const tab = ({ to, label, icon: Icon }: Page) => (
    <Link key={to} to={to} activeOptions={{ exact: to === '/', includeSearch: false }}>
      <Icon size={22} />{label}
      {to === '/my-room' && unread > 0 && <span className="count-badge" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}
    </Link>
  );
  if (!canReport(user)) return <nav className="tabbar" aria-label="Tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>{tabs.map(tab)}</nav>;
  return (
    <nav className="tabbar" aria-label="Tabs">
      {tabs.slice(0, 2).map(tab)}
      <Link to="/report" className="tab-report"><Camera size={22} />Report{queued > 0 && <span className="count-badge" aria-label={`${queued} waiting to be sent`}>{queued}</span>}</Link>
      {tabs.slice(2).map(tab)}
    </nav>
  );
}
