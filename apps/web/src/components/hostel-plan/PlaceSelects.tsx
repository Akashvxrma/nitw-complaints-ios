import { floorName, type HostelCode, KIND_LABELS, type Place, PLACE_KINDS } from '@complaints/shared';
import { HOSTELS, PLACES } from '@complaints/shared/hostels';
import type { ReactNode } from 'react';

export type Where = { block?: string; floor?: number };
type AreaProps = { hostel: HostelCode; value: Where; onChange: (next: Where) => void; /** Adds "All floors" and the like. */ optional?: boolean };

/** Part and floor, as plain selects: the same choice as pressing the building. */
export function AreaSelects({ hostel, value, onChange, optional = false }: AreaProps) {
  const { parts, partWord, levels } = HOSTELS[hostel];
  return (
    <>
      <label>{partWord}
        <select value={value.block ?? ''} onChange={(e) => onChange({ ...value, block: e.target.value || undefined })}>
          <option value="" disabled={!optional}>{optional ? `All ${partWord.toLowerCase()}s` : `Choose a ${partWord.toLowerCase()}`}</option>
          {parts.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
        </select>
      </label>
      <label>Floor
        <select value={value.floor ?? ''} onChange={(e) => onChange({ ...value, floor: e.target.value === '' ? undefined : Number(e.target.value) })}>
          <option value="" disabled={!optional}>{optional ? 'All floors' : 'Choose a floor'}</option>
          {Array.from({ length: levels }, (_, floor) => <option key={floor} value={floor}>{floorName(floor)}</option>)}
        </select>
      </label>
    </>
  );
}

type PlaceProps = {
  hostel: HostelCode; block: string; floor: number; value: string | null; onChange: (placeId: string) => void;
  canPick: (place: Place) => boolean;
  /** Listed, so nobody wonders where it went, but not to be chosen. */
  isOff?: (place: Place) => boolean; labelOf?: (place: Place) => string; noteOf?: (place: Place) => string | undefined; label: ReactNode;
};

/** Every place on one part of one floor that can be picked, grouped by kind. */
export function PlaceSelect({ hostel, block, floor, value, onChange, canPick, isOff, labelOf, noteOf, label }: PlaceProps) {
  const places = PLACES.filter((p) => p.hostelCode === hostel && p.block === block && p.floor === floor && canPick(p));
  const kinds = PLACE_KINDS.filter((kind) => places.some((p) => p.kind === kind));
  const option = (p: Place) => {
    const note = noteOf?.(p);
    return <option key={p.id} value={p.id} disabled={isOff?.(p)}>{labelOf?.(p) ?? p.label}{note ? `, ${note}` : ''}</option>;
  };
  return (
    <label>{label}
      <select value={places.some((p) => p.id === value) ? value! : ''} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>{places.length ? 'Choose one' : 'Nothing to choose here'}</option>
        {kinds.length === 1 ? places.map(option) : kinds.map((kind) => <optgroup key={kind} label={KIND_LABELS[kind]}>{places.filter((p) => p.kind === kind).map(option)}</optgroup>)}
      </select>
    </label>
  );
}
