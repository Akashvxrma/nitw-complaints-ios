import type { UserRole } from '@complaints/shared';
import { BookUser, Building2, ChartNoAxesColumn, DoorOpen, House, ListChecks, ScanLine, ShieldCheck, type LucideIcon } from 'lucide-react';
import { isManager, isStaff } from '../features/auth/roles';

export type PagePath = '/' | '/building' | '/metrics' | '/my-room' | '/scan' | '/directory' | '/triage' | '/admin';
export type Page = { to: PagePath; label: string; icon: LucideIcon };

const PAGES = {
  feed: { to: '/', label: 'Feed', icon: House },
  building: { to: '/building', label: 'Building', icon: Building2 },
  metrics: { to: '/metrics', label: 'Metrics', icon: ChartNoAxesColumn },
  room: { to: '/my-room', label: 'My room', icon: DoorOpen },
  scan: { to: '/scan', label: 'Scan a tag', icon: ScanLine },
  directory: { to: '/directory', label: 'Contacts', icon: BookUser },
  triage: { to: '/triage', label: 'Queue', icon: ListChecks },
  admin: { to: '/admin', label: 'Manage', icon: ShieldCheck },
} as const satisfies Record<string, Page>;

type Person = { role: UserRole; residence: unknown } | null;

/** Every page this person can use, the most used first. The API enforces each one; this only leaves out what it would refuse. */
export function pagesFor(user: Person): Page[] {
  if (!user) return [];
  if (user.role === 'STUDENT') return user.residence ? [PAGES.feed, PAGES.building, PAGES.metrics, PAGES.room, PAGES.scan, PAGES.directory] : [PAGES.directory];
  if (!isStaff(user.role)) return [PAGES.directory];
  return [PAGES.triage, PAGES.feed, PAGES.building, PAGES.metrics, ...(isManager(user.role) ? [PAGES.admin] : []), PAGES.directory];
}

/** Only residents report, so only they get the button. */
export const canReport = (user: Person) => user?.role === 'STUDENT' && !!user.residence;

/** The phone's tab bar: residents get Report in the middle, staff their five pages. */
export const tabsFor = (user: Person) => pagesFor(user).slice(0, canReport(user) ? 4 : 5);
