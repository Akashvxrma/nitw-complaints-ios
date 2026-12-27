// Read models: hostel metrics, CSV export and the directory.
import type { Category, HostelCode } from './constants';
import type { LadderContact } from './triage-schemas';

/** FR-20: below this many closed issues a median is noise, so none is shown. */
export const MIN_SAMPLE = 5;
export const PULSE_WEEKS = 12;
export const CSV_PAGE = 500;

export const CSV_COLUMNS = [
  'public_id', 'category', 'hostel', 'block', 'floor', 'place_kind', 'status', 'severity', 'upvotes',
  'verified_count', 'disputed_count', 'created_at', 'acknowledged_at', 'resolved_at', 'sla_hours_elapsed',
] as const;

/** Percentages are 0 to 100. Null means there is nothing to measure, or too little for a median. */
export type Scorecard = {
  total: number;
  open: number;
  resolved: number;
  overdue: number;
  overduePct: number | null;
  closedSample: number;
  medianAckHours: number | null;
  medianResolveHours: number | null;
  slaMetPct: number | null;
  verifiedPct: number | null;
  reopenPct: number | null;
};

export type WeekPoint = { weekStart: string; opened: number; resolved: number };

export const DEPARTMENTS = ['HOSTEL_OFFICE', 'MAINTENANCE', 'MESS', 'NETWORK', 'HEALTH', 'SECURITY', 'HELPLINES'] as const;
export type Department = (typeof DEPARTMENTS)[number];

export type DirectoryEntry = LadderContact & {
  id: string;
  department: Department;
  hostelCode: HostelCode | null;
  category: Category | null;
  slaAckHours: number;
  slaResolveHours: number;
  verifiedAt: number | null;
};
export type Directory = { entries: DirectoryEntry[] };
