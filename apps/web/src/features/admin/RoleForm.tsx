import { CATEGORIES, CATEGORY_LABELS, HOSTEL_CODES, USER_ROLES, type AdminUser, type HostelCode, type RoleAssignment, type UserRole } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { useId, useState } from 'react';
import { userMessage } from '../../lib/errors';
import { useSession } from '../../lib/session';
import { toast } from '../../lib/toast';
import { roleLabel } from '../auth/roles';
import { InlineConfirm } from './InlineConfirm';
import { useAssignRole } from './queries';
import { rolePlan, type RoleDraft } from './rules';

type ChecksProps = { legend: string; options: readonly string[]; value: string[]; onChange: (value: string[]) => void; label: (v: string) => string };

function Checks({ legend, options, value, onChange, label }: ChecksProps) {
  const all = value.length === options.length;
  return (
    <fieldset className="admin-checks">
      <legend>{legend}</legend>
      {options.map((v) => (
        <label key={v} className="check">
          <input type="checkbox" checked={value.includes(v)} onChange={(e) => onChange(e.target.checked ? [...value, v] : value.filter((x) => x !== v))} />{label(v)}
        </label>
      ))}
      <button type="button" className="ghost" onClick={() => onChange(all ? [] : [...options])}>{all ? 'Clear' : 'Tick all'}<span className="visually-hidden"> {legend.toLowerCase()}</span></button>
    </fieldset>
  );
}

/** Says what the change will do before it is saved. Giving or removing admin powers is asked twice. */
export function RoleForm({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const assign = useAssignRole(user.id);
  const self = useSession().user?.id ?? null;
  const [draft, setDraft] = useState<RoleDraft>({ role: user.role, hostels: user.assignedHostels, categories: user.assignedCategories });
  const [note, setNote] = useState('');
  const planId = useId();
  const { problem, summary, risky } = rolePlan(user, draft, self);
  const set = (patch: Partial<RoleDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const resolver = draft.role === 'RESOLVER';
  const scoped = resolver || draft.role === 'WARDEN';

  const save = async () => {
    await assign.mutateAsync({
      role: draft.role,
      assignedHostels: (scoped ? draft.hostels : []) as RoleAssignment['assignedHostels'],
      assignedCategories: (resolver ? draft.categories : []) as RoleAssignment['assignedCategories'],
      note,
    });
    toast(`Role saved for ${user.displayName}`);
    onClose();
  };

  return (
    <form className="stack" aria-label={`Role of ${user.displayName}`} onSubmit={(e) => { e.preventDefault(); if (!risky && !problem) void save().catch(() => undefined); }}>
      <label>Role
        <select value={draft.role} onChange={(e) => set({ role: e.target.value as UserRole })} aria-describedby={planId}>
          {USER_ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
        </select>
      </label>
      {scoped && <Checks legend="Hostels" options={HOSTEL_CODES} value={draft.hostels} onChange={(hostels) => set({ hostels })} label={(v) => HOSTELS[v as HostelCode].shortName} />}
      {resolver && <Checks legend="Kinds of problem" options={CATEGORIES} value={draft.categories} onChange={(categories) => set({ categories })} label={(v) => CATEGORY_LABELS[v as keyof typeof CATEGORY_LABELS]} />}
      <label>Reason (kept in the audit log)<input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>
      <p id={planId} className="admin-plan" role="status">{problem ?? summary}</p>
      {assign.error && <p className="problem" role="alert">{userMessage(assign.error)}</p>}
      <div className="actions">
        {risky
          ? <InlineConfirm className="primary" label="Save role" confirm="Save role" disabled={assign.isPending || problem !== null} question={summary} onConfirm={save} />
          : <button type="submit" className="primary" disabled={assign.isPending || problem !== null}>{assign.isPending ? 'Saving…' : 'Save role'}</button>}
        <button type="button" className="ghost" disabled={assign.isPending} onClick={onClose}>Close without saving</button>
      </div>
    </form>
  );
}
