import { CATEGORY_LABELS, ISSUE_STATUSES, type Category, type IssueStatus, type HostelCode, type TriageQuery } from '@complaints/shared';
import { HOSTELS, partName } from '@complaints/shared/hostels';
import { SlidersHorizontal, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { STATUS_WORDS } from '../../components/status-words';

type Props = { filter: TriageQuery; categories: readonly Category[]; hostels: readonly HostelCode[]; onChange: (filter: TriageQuery) => void };

/** Overdue is one tap; the rest folds behind a button on phones. Whatever is on shows as a chip that turns it off. */
export function Filters({ filter, categories, hostels, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const all = useRef<HTMLButtonElement>(null);
  const set = (patch: Partial<TriageQuery>) => onChange({ ...filter, ...patch });
  // Block codes repeat between the hostels, so a part can be chosen once the hostel is known.
  const hostel = filter.hostel ?? (hostels.length === 1 ? hostels[0] : undefined);
  const active: [keyof TriageQuery, string][] = [];
  if (filter.status) active.push(['status', STATUS_WORDS[filter.status]]);
  if (filter.category) active.push(['category', CATEGORY_LABELS[filter.category]]);
  if (filter.hostel) active.push(['hostel', HOSTELS[filter.hostel].shortName]);
  if (filter.block && hostel) active.push(['block', partName(hostel, filter.block)]);
  // A chip leaves with its filter, so the keyboard goes back to the start of the filters.
  const clear = (next: TriageQuery) => {
    onChange(next);
    all.current?.focus();
  };

  return (
    <div className="triage-filters" role="group" aria-label="Filter the queue">
      <div className="triage-filter-bar">
        <div className="segmented">
          <button ref={all} type="button" aria-pressed={!filter.overdue} onClick={() => set({ overdue: undefined })}>All reports</button>
          <button type="button" aria-pressed={filter.overdue === 'true'} onClick={() => set({ overdue: 'true' })}>Late only</button>
        </div>
        <button type="button" className="ghost triage-filter-toggle" aria-expanded={open} aria-controls="triage-fields" onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={18} />Filters{active.length > 0 && ` (${active.length})`}
        </button>
      </div>
      <div id="triage-fields" className="triage-fields" data-open={open}>
        <label>Status
          <select value={filter.status ?? ''} onChange={(e) => set({ status: (e.target.value || undefined) as IssueStatus | undefined })}>
            <option value="">All active</option>
            {ISSUE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_WORDS[s]}</option>)}
          </select>
        </label>
        <label>Kind
          <select value={filter.category ?? ''} onChange={(e) => set({ category: (e.target.value || undefined) as Category | undefined })}>
            <option value="">All kinds</option>
            {categories.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
        </label>
        {hostels.length > 1 && (
          <label>Hostel
            <select value={filter.hostel ?? ''} onChange={(e) => set({ hostel: (e.target.value || undefined) as HostelCode | undefined, block: undefined })}>
              <option value="">Both hostels</option>
              {hostels.map((code) => <option key={code} value={code}>{HOSTELS[code].shortName}</option>)}
            </select>
          </label>
        )}
        {hostel && (
          <label>{HOSTELS[hostel].partWord}
            <select value={filter.block ?? ''} onChange={(e) => set({ block: e.target.value || undefined })}>
              <option value="">All {HOSTELS[hostel].partWord.toLowerCase()}s</option>
              {HOSTELS[hostel].parts.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          </label>
        )}
      </div>
      {active.length > 0 && (
        <div className="triage-chips">
          {active.map(([key, label]) => (
            <button key={key} type="button" className="soft" aria-label={`Remove filter: ${label}`} onClick={() => clear({ ...filter, [key]: undefined, ...(key === 'hostel' ? { block: undefined } : {}) })}>{label}<X size={16} /></button>
          ))}
          <button type="button" className="ghost" onClick={() => clear({})}>Reset filters</button>
        </div>
      )}
    </div>
  );
}
