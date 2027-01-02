import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { Camera, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { signOut } from '../features/auth/api';
import { gate, showsEarly } from '../features/auth/gate';
import { roleLabel } from '../features/auth/roles';
import { useInbox } from '../features/my-room/queries';
import { draftOwner, useDrafts } from '../features/report/outbox';
import { sessionStore, useSession } from '../lib/session';
import { useTheme } from '../lib/theme';
import { canReport, pagesFor, tabsFor } from './nav';
import { usePageChange } from './page-change';
import { TabBar } from './TabBar';
import { Toasts } from './Toasts';

export function AppShell() {
  const { theme, toggle } = useTheme();
  const { user, ready, authRequired } = useSession();
  const { pathname, href } = useLocation();
  const navigate = useNavigate();
  const queued = useDrafts().length;
  const unread = useInbox().data?.unread ?? 0;
  // The menu belongs to the page it was opened on, so any navigation closes it.
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const menuOpen = menuAt === pathname;
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const first = gate({ user, ready, offline: !user && draftOwner() !== null }, pathname);
  const content = usePageChange(pathname);

  // Signed out (or a 401 that survived one refresh) goes to /auth and comes back; no room yet goes to /register.
  useEffect(() => {
    if (authRequired) sessionStore.update({ authRequired: false });
    if (first === '/register') void navigate({ to: '/register', replace: true });
    else if (first === '/auth') void navigate({ to: '/auth', search: { redirect: href === '/' ? undefined : href }, replace: true });
  }, [authRequired, first, href, navigate]);

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (e: PointerEvent) => !header.current?.contains(e.target as Node) && setMenuAt(null);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuAt(null);
      menuButton.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menuOpen]);

  const onSignOut = () => {
    setMenuAt(null);
    void signOut();
  };
  const pages = pagesFor(user);
  const tabs = tabsFor(user);
  const badge = (to: string) => to === '/my-room' && unread > 0 && <span className="count-badge" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>;
  const report = canReport(user);

  return (
    <div className="app">
      <a href="#content" className="button primary skip">Skip to content</a>
      <header className="top" ref={header}>
        <Link to="/" className="brand">NITW Hostel Complaints</Link>
        {pages.length > 1 && (
          <nav className="top-links" aria-label="Main pages">
            {tabs.map(({ to, label }) => <Link key={to} to={to} activeOptions={{ exact: to === '/', includeSearch: false }}>{label}{badge(to)}</Link>)}
          </nav>
        )}
        <div className="top-tools">
          <button type="button" className="icon ghost" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          {user && (
            <button ref={menuButton} type="button" className="ghost menu-button" aria-label="Menu" aria-expanded={menuOpen} aria-controls="all-pages" onClick={() => setMenuAt(menuOpen ? null : pathname)}>
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          )}
          {report && !['/', '/report'].includes(pathname) && (
            <Link to="/report" className="button primary top-report"><Camera size={18} />Report{queued > 0 && <span className="count-badge" aria-label={`${queued} waiting to be sent`}>{queued}</span>}</Link>
          )}
        </div>
        {user && (
          <nav id="all-pages" className="menu" aria-label="All pages" data-open={menuOpen} onClick={(e) => (e.target as Element).closest('a') && setMenuAt(null)}>
            <ul>
              {pages.map(({ to, label, icon: Icon }) => (
                <li key={to} data-in-bar={tabs.some((tab) => tab.to === to)}><Link to={to} activeOptions={{ exact: to === '/', includeSearch: false }}><Icon size={20} />{label}{badge(to)}</Link></li>
              ))}
            </ul>
            <div className="menu-account">
              <p><strong>{user.displayName}</strong><br /><span className="hint">{user.residence ? `Room ${user.residence.roomLabel}` : roleLabel(user.role)}</span></p>
              <button type="button" onClick={onSignOut}><LogOut size={18} />Sign out</button>
            </div>
            <p className="menu-legal"><Link to="/help">Help</Link> <Link to="/privacy">Privacy and your account</Link> <span className="hint">A student project, not an official NITW service.</span></p>
          </nav>
        )}
      </header>
      <main ref={content} id="content" tabIndex={-1} data-scroll-restoration-id="content">
        {/* Nothing of the page behind a gate is drawn, so it asks the API for nothing either. */}
        {first || (!ready && !showsEarly(pathname)) ? <p className="page-state" role="status">One moment…</p> : <Outlet />}
      </main>
      <Toasts />
      <TabBar user={user} queued={queued} unread={unread} />
    </div>
  );
}
