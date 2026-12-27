import { BULK_MAX } from '@complaints/shared';
import { CheckCheck } from 'lucide-react';

type Props = { open: number; chosen: number; busy: boolean; onAll: (on: boolean) => void; onAcknowledge: () => void };

/** Choosing several: how many are chosen, and the one thing that can be done with all of them. */
export function BulkBar({ open, chosen, busy, onAll, onAcknowledge }: Props) {
  const all = chosen === open;
  return (
    <div className="triage-bulk" role="group" aria-label="Chosen reports" data-chosen={chosen > 0}>
      <label className="check">
        <input type="checkbox" checked={all} ref={(box) => { if (box) box.indeterminate = chosen > 0 && !all; }} onChange={() => onAll(!all)} />
        <span aria-live="polite">{chosen ? `${chosen} of ${open} open chosen` : `Choose all ${open} open`}</span>
      </label>
      {chosen > 0 && (
        <button type="button" className="primary" disabled={busy} onClick={onAcknowledge}>
          <CheckCheck size={18} />{busy ? 'Acknowledging…' : chosen > BULK_MAX ? `Acknowledge first ${BULK_MAX}` : `Acknowledge ${chosen}`}
        </button>
      )}
    </div>
  );
}
