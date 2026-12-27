import type { Category, HostelMetrics, PartScore } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { FeedSearch } from '../feed/search';

type By = 'kind' | 'floor' | 'part';
const SHOWN = 5;

/** Where the open complaints are, one way of looking at a time. Every row opens those complaints. */
export function WhereBars({ data }: { data: HostelMetrics }) {
  const { hostelCode, byCategory, byFloor, byBlock } = data;
  const [by, setBy] = useState<By>('kind');
  const [all, setAll] = useState(false);
  const views: Record<By, { label: string; parts: PartScore[]; search: (key: string) => FeedSearch }> = {
    kind: { label: 'Problem', parts: byCategory, search: (key) => ({ category: key as Category }) },
    floor: { label: 'Floor', parts: byFloor, search: (key) => ({ floor: Number(key) }) },
    part: { label: HOSTELS[hostelCode].partWord, parts: byBlock, search: (key) => ({ block: key }) },
  };
  const { parts, search } = views[by];
  const busy = parts.filter((p) => p.open > 0).sort((a, b) => b.open - a.open || b.overdue - a.overdue);
  const most = busy[0]?.open ?? 1;
  return (
    <section className="where" aria-labelledby="where-title">
      <div className="where-head">
        <h2 id="where-title">Where are the problems?</h2>
        <div className="segmented" role="group" aria-label="Group by">
          {(Object.keys(views) as By[]).map((key) => <button key={key} type="button" aria-pressed={by === key} onClick={() => { setBy(key); setAll(false); }}>{views[key].label}</button>)}
        </div>
      </div>
      {!busy.length && <p className="hint">Nothing is waiting to be fixed.</p>}
      <ol className="where-list">
        {busy.slice(0, all ? undefined : SHOWN).map((p) => (
          <li key={p.key}>
            <Link to="/" search={{ hostel: hostelCode, ...search(p.key) }}>
              <span className="where-name">{p.label}</span>
              <span className="where-count"><b>{p.open}</b> open{p.overdue > 0 && <>, <span className="where-late">{p.overdue} late</span></>}</span>
              <ChevronRight size={18} aria-hidden="true" />
              <span className="where-bar" aria-hidden="true">{p.overdue > 0 && <i data-heat="late" style={{ width: `${(p.overdue / most) * 100}%` }} />}{p.open > p.overdue && <i style={{ width: `${((p.open - p.overdue) / most) * 100}%` }} />}</span>
            </Link>
          </li>
        ))}
      </ol>
      {busy.length > SHOWN && <button type="button" className="ghost where-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${busy.length}`}</button>}
    </section>
  );
}
