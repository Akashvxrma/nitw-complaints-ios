// Fills the escalation ladder and the directory. Published contacts are shown as listed by the institute, but nothing is
// emailed to them until an admin confirms them on /admin/contacts (verified_at).
import type { D1Database } from '@cloudflare/workers-types';
import { slaHours, type Severity } from '@complaints/shared';
import { LADDER, LISTED_AT, SERVICES, type Rung } from './contacts-data';

const SEVERITY_BY_TIER: Record<Rung['tier'], Severity> = { 1: 'low', 2: 'medium', 3: 'high', 4: 'high' };

type Row = Record<string, string | number | null>;
const rungRow = (r: Rung): Row => {
  const sla = slaHours('OTHER', SEVERITY_BY_TIER[r.tier]);
  return { id: `seed:${r.hostel}:${r.tier}`, hostel_code: r.hostel, tier: r.tier, role_title: r.role, office_name: r.office, officer_name: r.officer ?? null, phone: r.phone ?? null, email: r.email ?? null, department: null, sla_ack_hours: sla.ack, sla_resolve_hours: sla.resolve, listed_at: LISTED_AT };
};
const rows = (): Row[] => [
  ...LADDER.map(rungRow),
  ...SERVICES.map((s) => ({
    id: `service:${s.key}`, hostel_code: s.hostel ?? null, tier: 0, role_title: s.role, office_name: s.office, officer_name: s.officer ?? null, phone: s.phone ?? null, email: s.email ?? null,
    department: s.department, sla_ack_hours: 1, sla_resolve_hours: 24, listed_at: s.national ? null : LISTED_AT,
  })),
];

/**
 * Returns how many rows were new or filled in. Hostels must be seeded first (foreign key). A row an admin has saved, or
 * that already has a person, number or address, is never touched; an empty placeholder is filled.
 */
export async function seedEscalationContacts(db: D1Database): Promise<number> {
  const results = await db.batch(
    rows().map((row) => {
      const columns = Object.keys(row);
      const set = columns.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
      return db
        .prepare(
          `INSERT INTO escalation_contacts (${columns.join(', ')}, active) VALUES (${columns.map(() => '?').join(', ')}, 1)
           ON CONFLICT (id) DO UPDATE SET ${set} WHERE verified_at IS NULL AND officer_name IS NULL AND phone IS NULL AND email IS NULL`,
        )
        .bind(...Object.values(row));
    }),
  );
  return results.reduce((n, r) => n + r.meta.changes, 0);
}
