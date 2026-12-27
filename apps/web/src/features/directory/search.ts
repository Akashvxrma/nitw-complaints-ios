import { CATEGORY_LABELS, DEPARTMENTS, type Department, type DirectoryEntry } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';

export const DEPARTMENT_LABELS: Record<Department, string> = {
  HOSTEL_OFFICE: 'Hostel office', MAINTENANCE: 'Maintenance', MESS: 'Mess', NETWORK: 'Wi-Fi and LAN', HEALTH: 'Health',
  SECURITY: 'Security', HELPLINES: 'Helplines',
};

const URGENT: Department[] = ['HELPLINES', 'SECURITY', 'HEALTH'];
/** Who you need in a hurry comes first. */
export const DEPARTMENT_ORDER = [...URGENT, ...DEPARTMENTS.filter((d) => !URGENT.includes(d))];

/** Every word must be found somewhere in the entry, in any order; a number matches however it is spaced. */
export function matches(e: DirectoryEntry, query: string): boolean {
  const text = [e.officeName, e.roleTitle, e.officerName, e.phone, e.email, e.hostelCode && HOSTELS[e.hostelCode].shortName, e.category && CATEGORY_LABELS[e.category], DEPARTMENT_LABELS[e.department]]
    .filter(Boolean).join(' ').toLowerCase();
  const digits = query.replace(/[\s()+-]/g, '');
  if (/^\d{3,}$/.test(digits) && (e.phone ?? '').replace(/\D/g, '').includes(digits)) return true;
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
