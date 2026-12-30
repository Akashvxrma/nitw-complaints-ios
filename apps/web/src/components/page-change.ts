// What a full page load would do for free: a title for the tab and the history, and the keyboard back at the top.
import { useEffect, useRef } from 'react';

const APP = 'NITW Hostel Complaints';
const TITLES: Record<string, string> = {
  '/': 'Complaints', '/auth': 'Sign in', '/register': 'Your room', '/report': 'Report a problem', '/building': 'Building', '/metrics': 'Metrics', '/my-room': 'My room',
  '/scan': 'Scan a tag', '/directory': 'Contacts', '/triage': 'Queue', '/admin': 'Manage', '/admin/complaints': 'Manage complaints', '/admin/roles': 'Manage roles',
  '/admin/contacts': 'Manage contacts', '/privacy': 'Privacy', '/help': 'Help',
};

export function titleOf(pathname: string): string {
  const issue = /^\/i\/([\w-]+)$/.exec(pathname);
  const page = issue ? `Report ${issue[1]!.toUpperCase()}` : TITLES[pathname];
  return page ? `${page} | ${APP}` : APP;
}

/** For <main>. The first page keeps the focus the browser gave it, and a page that placed the focus itself keeps that. */
export function usePageChange(pathname: string) {
  const content = useRef<HTMLElement>(null);
  const shown = useRef(pathname);
  useEffect(() => {
    document.title = titleOf(pathname);
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (!content.current?.contains(document.activeElement)) content.current?.focus({ preventScroll: true });
  }, [pathname]);
  return content;
}
