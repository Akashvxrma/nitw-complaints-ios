// Hostels and places from the bundled registry. Idempotent; staff corrections live in place_overrides and are never touched.
import type { D1Database } from '@cloudflare/workers-types';
import { HOSTEL_CODES } from '@complaints/shared';
import { HOSTELS, PLACES } from '@complaints/shared/hostels';

/** Well under D1's 100 KB statement limit, which counts the values once they are written into a SQL file. */
const ROWS_PER_STATEMENT = 300;

export async function seedHostels(db: D1Database): Promise<{ hostels: number; places: number }> {
  const hostels = HOSTEL_CODES.map((code) => {
    const { name, shortName, levels } = HOSTELS[code];
    return db
      .prepare(
        `INSERT INTO hostels (hostel_code, name, short_name, levels) VALUES (?, ?, ?, ?)
         ON CONFLICT(hostel_code) DO UPDATE SET name = excluded.name, short_name = excluded.short_name, levels = excluded.levels`,
      )
      .bind(code, name, shortName, levels);
  });
  const chunks = Array.from({ length: Math.ceil(PLACES.length / ROWS_PER_STATEMENT) }, (_, i) => PLACES.slice(i * ROWS_PER_STATEMENT, (i + 1) * ROWS_PER_STATEMENT));
  const places = chunks.map((chunk) =>
    db
      .prepare(
        `INSERT INTO places (id, hostel_code, block, floor, kind, label, beds)
         SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6 FROM json_each(?) WHERE true
         ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, label = excluded.label, beds = excluded.beds`,
      )
      .bind(JSON.stringify(chunk.map((p) => [p.id, p.hostelCode, p.block, p.floor, p.kind, p.label, p.beds]))),
  );
  await db.batch([...hostels, ...places]);
  return { hostels: hostels.length, places: PLACES.length };
}
