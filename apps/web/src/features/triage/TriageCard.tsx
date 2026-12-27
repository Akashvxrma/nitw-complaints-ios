import { CATEGORY_LABELS, canTransition, isClosed, type TriageItem } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { Link } from '@tanstack/react-router';
import { Check, CircleCheckBig, CirclePause, Clock, Ellipsis, Play, RotateCcw, TriangleAlert, ChevronUp } from 'lucide-react';
import { useRef, useState, type MouseEvent } from 'react';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadge';
import { userMessage } from '../../lib/errors';
import { ago } from '../../lib/time';
import { withArea } from '../issue/place';
import { PartsForm, ReassignForm, ResolveForm, type Run } from './CardForms';
import { clockWords } from './words';

const FORMS = { resolve: ResolveForm, parts: PartsForm, reassign: ReassignForm } as const;
type Panel = keyof typeof FORMS;
const MAIN = {
  acknowledge: { label: 'Acknowledge', Icon: Check },
  start: { label: 'Start work', Icon: Play },
  resolve: { label: 'Mark fixed', Icon: CircleCheckBig },
} as const;
const TIERS: Record<number, string> = { 2: 'the warden', 3: 'the chief warden' };
const CLOCK_ICON = { late: TriangleAlert, soon: Clock, paused: CirclePause, fine: Clock, none: Clock } as const;
/** `first` tops the queue and is set larger; `lead` lets its button be the page's one main act. */
type Props = { item: TriageItem; first: boolean; lead: boolean; selected: boolean; onSelect: (on: boolean) => void; run: Run };

/** One row of the queue: how late, what, where, and the one likely next step. Everything else is behind "More". */
export function TriageCard({ item, first, lead, selected, onSelect, run }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const row = useRef<HTMLLIElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const closed = isClosed(item.status);
  const canStart = canTransition(item.status, 'In progress');
  // The sensible next step is the row's main button: acknowledge, then start, then resolve.
  const main = item.status === 'Open' ? 'acknowledge' : canStart ? 'start' : 'resolve';
  const { label, Icon } = MAIN[main];
  const clock = clockWords(item.sla);
  const ClockIcon = CLOCK_ICON[clock.state];

  const quick = (action: Parameters<Run>[0]) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    run(action).catch((error: unknown) => setProblem(userMessage(error))).finally(() => setBusy(false));
  };
  const acknowledge = () => quick({ kind: 'acknowledge', publicIds: [item.publicId] });
  const start = () => quick({ kind: 'status', publicId: item.publicId, input: { to: 'In progress', note: '', instantFix: false, afterMedia: [], emergencyOverride: false } });
  const toggle = (key: Panel) => (e: MouseEvent<HTMLButtonElement>) => {
    opener.current = e.currentTarget;
    setPanel(panel === key ? null : key);
  };
  const cancel = () => {
    setPanel(null);
    opener.current?.focus();
  };
  const Form = panel && FORMS[panel];

  return (
    <li ref={row} className="triage-card" data-row={item.publicId} data-first={first} data-chosen={selected} tabIndex={-1}>
      {item.status === 'Open' && (
        <label className="check triage-pick">
          <input type="checkbox" checked={selected} onChange={(e) => onSelect(e.target.checked)} aria-label={`Choose ${item.title}`} />
        </label>
      )}
      <p className="triage-clock" data-state={clock.state}><ClockIcon size={18} aria-hidden="true" /><span><b>{clock.figure}</b> {clock.rest}</span></p>
      <div className="triage-body">
        <h3><Link to="/i/$issueId" params={{ issueId: item.publicId }}>{item.title}</Link></h3>
        <p className="triage-meta triage-where">
          <span>{HOSTELS[item.place.hostelCode].shortName}: {withArea(item.place)}{item.spotNote ? ` (${item.spotNote})` : ''}</span>
          <span>{CATEGORY_LABELS[item.category]}</span>
        </p>
        <p className="strip">
          <StatusBadge status={item.status} />
          <SeverityBadge severity={item.severity} />
          {item.escalationTier > 1 && <span className="badge flag-bad"><TriangleAlert size={14} />Passed up to {TIERS[item.escalationTier] ?? 'the dean'}</span>}
          {item.chronicReopen && <span className="badge flag-bad"><RotateCcw size={14} />Keeps coming back</span>}
          {item.upvotes > 0 && <span className="badge flag-votes"><ChevronUp size={16} />{item.upvotes} upvote{item.upvotes === 1 ? '' : 's'}</span>}
        </p>
        <p className="triage-meta">
          <span className="mono">{item.publicId}</span>
          <span>Reported {ago(item.createdAt)}</span>
          {item.externalTicketRef && <span>Ticket {item.externalTicketRef}</span>}
        </p>
      </div>
      {!closed && (
        <div className="triage-actions">
          {/* One button that changes with the status, so the keyboard stays on it after each step. */}
          <button type="button" className={lead && !panel ? 'primary' : 'soft'} aria-disabled={busy} aria-expanded={main === 'resolve' ? panel === 'resolve' : undefined}
            onClick={main === 'resolve' ? toggle('resolve') : main === 'start' ? start : acknowledge}>
            <Icon size={18} />{busy ? 'Saving…' : label}<span className="visually-hidden">: {item.title}</span>
          </button>
          <button type="button" className="ghost" aria-label={`More actions for ${item.title}`} aria-expanded={more} onClick={() => setMore(!more)}><Ellipsis size={20} />More</button>
        </div>
      )}
      {!closed && more && (
        <div className="triage-extra" role="group" aria-label="More actions">
          {main === 'acknowledge' && canStart && <button type="button" aria-disabled={busy} onClick={start}>Start work</button>}
          {main !== 'resolve' && <button type="button" aria-expanded={panel === 'resolve'} onClick={toggle('resolve')}>Mark fixed</button>}
          <button type="button" aria-expanded={panel === 'parts'} onClick={toggle('parts')}>Waiting for parts</button>
          <button type="button" aria-expanded={panel === 'reassign'} onClick={toggle('reassign')}>Wrong kind of problem</button>
          <p className="hint">Priority score {Math.round(item.priorityScore)}. It sets the order of this list.</p>
        </div>
      )}
      {problem && <p className="problem" role="alert">{problem}</p>}
      {/* A card that changes closes its form: the key resets its fields. */}
      {Form && !closed && <Form key={item.status} item={item} onCancel={cancel} run={async (action) => { await run(action); row.current?.focus(); setPanel(null); setMore(false); }} />}
    </li>
  );
}
