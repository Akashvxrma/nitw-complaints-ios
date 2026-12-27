import { CATEGORIES, CATEGORY_LABELS, type Category, type FeedSort, type HostelCode } from '@complaints/shared';
import { SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { AreaSelects } from '../../components/hostel-plan/PlaceSelects';
import { filterWords, isFiltered, type FeedSearch, type FeedState } from './search';

type Props = { hostel: HostelCode; search: FeedSearch; onChange: (next: FeedSearch) => void };

const SORTS: [FeedSort, string][] = [['hot', 'Hot'], ['new', 'New'], ['top', 'Top']];

/** The order, and one button that opens everything else. */
export function FeedFilters({ hostel, search, onChange }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="feed-filters" role="group" aria-label="Filter complaints">
      <div className="feed-bar">
        <h2>Complaints</h2>
        <div className="segmented" role="group" aria-label="Order">
          {SORTS.map(([sort, label]) => (
            <button key={sort} type="button" aria-pressed={(search.sort ?? 'hot') === sort} onClick={() => onChange({ ...search, sort: sort === 'hot' ? undefined : sort })}>{label}</button>
          ))}
        </div>
        <button type="button" aria-expanded={open} aria-controls="feed-selects" onClick={() => setOpen(!open)}><SlidersHorizontal size={18} />Filter</button>
      </div>
      <div className="feed-selects" id="feed-selects" data-open={open}>
        <AreaSelects hostel={hostel} optional value={search} onChange={(where) => onChange({ ...search, ...where })} />
        <label>Kind
          <select value={search.category ?? ''} onChange={(e) => onChange({ ...search, category: (e.target.value || undefined) as Category | undefined })}>
            <option value="">All kinds</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
        </label>
        <label>Show
          <select value={search.state ?? 'open'} onChange={(e) => onChange({ ...search, state: e.target.value === 'open' ? undefined : (e.target.value as FeedState) })}>
            <option value="open">Not fixed yet</option>
            <option value="fixed">Fixed</option>
            <option value="all">Everything</option>
          </select>
        </label>
      </div>
      {isFiltered(search) && <p className="feed-chosen"><strong>{filterWords(search, hostel)}</strong><button type="button" className="ghost" onClick={() => onChange({ hostel: search.hostel, sort: search.sort })}><X size={18} />Clear</button></p>}
    </div>
  );
}
