import type { HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';

type Props = { hostels: readonly HostelCode[]; value: HostelCode; onChange: (hostel: HostelCode) => void };

/** For staff of both hostels. A resident has one, so there is nothing to switch. */
export function HostelSwitch({ hostels, value, onChange }: Props) {
  if (hostels.length < 2) return null;
  return (
    <div className="segmented" role="group" aria-label="Hostel">
      {hostels.map((code) => <button key={code} type="button" aria-pressed={code === value} onClick={() => onChange(code)}>{HOSTELS[code].shortName}</button>)}
    </div>
  );
}
