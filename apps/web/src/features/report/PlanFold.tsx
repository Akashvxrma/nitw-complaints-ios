import type { HostelCode, Place } from '@complaints/shared';
import { areaLabel, findPlace } from '@complaints/shared/hostels';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { FloorPlan } from '../../components/hostel-plan/FloorPlan';

type Props = { hostel: HostelCode; block: string; floor: number; selected: string | null; mine: string; labelOf: (place: Place) => string; canPick: (place: Place) => boolean; onPick: (place: Place) => void };

/** The same choice on a drawing. Never needed, so it is folded away, and drawn only once it is opened. */
export function PlanFold({ hostel, block, floor, onPick, ...plan }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details className="plan-fold" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Show on floor plan<ChevronDown size={18} aria-hidden="true" /></summary>
      {open && <div className="hostel-scene"><FloorPlan hostel={hostel} block={block} floor={floor} {...plan} label={areaLabel({ hostelCode: hostel, block, floor })} onPick={(id) => {
        const place = findPlace(id);
        if (place) onPick(place);
      }} /></div>}
    </details>
  );
}
