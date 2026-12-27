// The escalation ladder of each hostel: caretaker, warden, chief warden, dean of student welfare. Every rung is an
// UNVERIFIED placeholder (verified_at NULL) with no name, phone or email, because the institute has not confirmed any.
// An admin fills them in on /admin/contacts. Existing rows are never overwritten.
import type { D1Database } from '@cloudflare/workers-types';
import { HOSTEL_CODES, slaHours, type Department, type HostelCode, type Severity } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';

type Rung = { hostel: HostelCode; tier: 1 | 2 | 3 | 4; role: string; office: string };

export const contactLadder = (): Rung[] =>
  HOSTEL_CODES.flatMap((hostel): Rung[] => {
    const { shortName } = HOSTELS[hostel];
    return [
      { hostel, tier: 1, role: 'Caretaker', office: `${shortName} Hostel Office` },
      { hostel, tier: 2, role: 'Warden', office: `${shortName} Warden Office` },
      { hostel, tier: 3, role: 'Chief Warden', office: "Chief Warden's Office" },
      { hostel, tier: 4, role: 'Dean of Student Welfare', office: "Dean's Office" },
    ];
  });

/** Directory entries that are not rungs (tier 0): national numbers, the same everywhere. */
const HELPLINES: [key: string, department: Department, role: string, office: string, phone: string][] = [
  ['emergency', 'HELPLINES', 'Emergency (police, fire, medical)', 'National Emergency Number', '112'],
  ['ambulance', 'HELPLINES', 'Ambulance', 'State Ambulance Service', '108'],
  ['anti-ragging', 'HELPLINES', 'Anti-ragging helpline', 'UGC Anti-Ragging', '1800-180-5522'],
];

const SEVERITY_BY_TIER: Record<Rung['tier'], Severity> = { 1: 'low', 2: 'medium', 3: 'high', 4: 'high' };

/** Returns how many rows were new. Hostels must be seeded first (foreign key). */
export async function seedEscalationContacts(db: D1Database): Promise<number> {
  const rungs = contactLadder().map((r) => {
    const sla = slaHours('OTHER', SEVERITY_BY_TIER[r.tier]);
    return db
      .prepare(
        `INSERT OR IGNORE INTO escalation_contacts (id, hostel_code, tier, role_title, office_name, whatsapp_enabled, sla_ack_hours, sla_resolve_hours, active)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, 1)`,
      )
      .bind(`seed:${r.hostel}:${r.tier}`, r.hostel, r.tier, r.role, r.office, sla.ack, sla.resolve);
  });
  const helplines = HELPLINES.map(([key, department, role, office, phone]) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO escalation_contacts (id, tier, role_title, office_name, phone, sla_ack_hours, sla_resolve_hours, department, active)
           VALUES (?, 0, ?, ?, ?, 1, 24, ?, 1)`,
      )
      .bind(`service:${key}`, role, office, phone, department),
  );
  const results = await db.batch([...rungs, ...helplines]);
  return results.reduce((n, r) => n + r.meta.changes, 0);
}
