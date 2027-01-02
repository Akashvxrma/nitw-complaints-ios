// FR-20/FR-21: one hostel's numbers and its CSV. Parts are places, never people, and no bedroom is ever named.
import {
  CATEGORIES, CATEGORY_LABELS, CSV_COLUMNS, CSV_PAGE, floorName, isClosed,
  type HostelCode, type HostelMetrics,
} from '@complaints/shared';
import { fullLabel, HOSTELS } from '@complaints/shared/hostels';
import type { D1Database } from '@cloudflare/workers-types';
import { csvLine } from '../../shared/csv';
import { findMetricRows, type MetricRow } from '../../shared/db/metric-rows';
import { logger } from '../../shared/logger';
import { partScore, scorecard, weeklySeries, worstFirst } from '../../shared/metrics';
import { slaOf } from '../../shared/sla-view';
import { requireHostel, type Viewer } from '../../shared/viewer';
import { countResidents, findExportPage, type Cursor } from './repository';

const WASHROOMS = 10;
const MOST_WANTED = 5;

function groupBy<K>(rows: MetricRow[], key: (r: MetricRow) => K): Map<K, MetricRow[]> {
  const groups = new Map<K, MetricRow[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

export async function getMetrics(db: D1Database, user: Viewer, hostel: HostelCode, now = Date.now()): Promise<HostelMetrics> {
  requireHostel(user, hostel);
  const [rows, residents] = await Promise.all([findMetricRows(db, hostel), countResidents(db, hostel)]);
  const { parts, plans } = HOSTELS[hostel];
  const floors = [...new Set(plans.flatMap((p) => p.floors))].sort((a, b) => a - b);
  // Grouped once: filtering every row again for each part would not fit 10 ms of CPU.
  const blocks = groupBy(rows, (r) => r.block);
  const levels = groupBy(rows, (r) => r.floor);
  const categories = groupBy(rows, (r) => r.category);
  const washrooms = groupBy(rows.filter((r) => r.kind === 'WASHROOM'), (r) => r.placeId);
  return {
    hostelCode: hostel,
    generatedAt: now,
    residents,
    scorecard: scorecard(rows, now),
    weekly: weeklySeries(rows, now),
    byBlock: parts.map((p) => partScore(p.code, p.name, blocks.get(p.code) ?? [], now)),
    byFloor: floors.map((f) => partScore(String(f), floorName(f), levels.get(f) ?? [], now)),
    byCategory: CATEGORIES.map((c) => partScore(c, CATEGORY_LABELS[c], categories.get(c) ?? [], now)).filter((p) => p.total > 0).sort(worstFirst),
    washrooms: [...washrooms].map(([id, own]) => partScore(id, fullLabel(own[0]!), own, now)).sort(worstFirst).slice(0, WASHROOMS),
    mostWanted: rows.filter((r) => !isClosed(r.status))
      .sort((a, b) => b.upvotes - a.upvotes || a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, MOST_WANTED)
      .map(({ publicId, title, upvotes }) => ({ publicId, title, upvotes })),
  };
}

type ExportRow = Awaited<ReturnType<typeof findExportPage>>[number];
const iso = (date: Date | null) => date?.toISOString() ?? null;
const line = (r: ExportRow, now: number) =>
  csvLine([
    r.publicId, r.category, r.hostelCode, r.block, r.floor, r.placeKind, r.status, r.severity, r.upvotes, r.verifiedCount, r.disputedCount,
    iso(r.createdAt), iso(r.acknowledgedAt), iso(r.resolvedAt), slaOf(r, now)?.elapsedHours ?? null,
  ]);

/** Exactly CSV_COLUMNS. One keyset page per pull, so memory stays flat. Staff only (route); a resolver gets their own categories. */
export function exportCsv(db: D1Database, user: Viewer, hostel: HostelCode, pageSize = CSV_PAGE): ReadableStream<Uint8Array> {
  requireHostel(user, hostel);
  const categories = user.role === 'RESOLVER' ? user.assignedCategories : null;
  const encoder = new TextEncoder();
  const now = Date.now();
  let cursor: Cursor | null = null;
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(csvLine(CSV_COLUMNS)));
    },
    async pull(controller) {
      try {
        const rows = await findExportPage(db, hostel, categories, cursor, pageSize);
        if (rows.length) controller.enqueue(encoder.encode(rows.map((r) => line(r, now)).join('')));
        const last = rows.at(-1);
        if (!last || rows.length < pageSize) return controller.close();
        cursor = { createdAt: last.createdAt, id: last.id };
      } catch (error) {
        logger.error('csv export failed', { hostel, error: String(error) });
        controller.error(error);
      }
    },
  });
}
