import { floorName, KIND_LABELS, type HostelCode, type Place } from '@complaints/shared';
import { HOSTELS, partName } from '@complaints/shared/hostels';
import { sharedKinds, spotChoices, type SharedKind } from './spots';

export type SharedChoice = { kind: SharedKind | null; block: string; floor: number };
type Props = { hostel: HostelCode; value: SharedChoice; placeId: string | null; labelOf: (place: Place) => string; isClosed: (place: Place) => boolean; onChange: (value: SharedChoice, placeId: string | null) => void };

/** What kind of place, which floor, and which one when there are several. */
export function SharedPlace({ hostel, value, placeId, labelOf, isClosed, onChange }: Props) {
  const go = (patch: Partial<SharedChoice>) => {
    const next = { ...value, ...patch };
    if (!next.kind) return;
    const { block, floor, spots } = spotChoices(hostel, next.kind, next);
    // One of them on that floor: nothing left to ask.
    onChange({ kind: next.kind, block, floor }, spots.length === 1 ? spots[0]!.id : null);
  };
  const found = value.kind && spotChoices(hostel, value.kind, value);
  const open = found ? found.spots.filter((p) => !isClosed(p)) : [];
  return (
    <>
      <fieldset>
        <legend>What kind of place?</legend>
        <div className="kind-choices">
          {sharedKinds(hostel).map((kind) => <button key={kind} type="button" className="choice" aria-pressed={kind === value.kind} onClick={() => go({ kind })}>{KIND_LABELS[kind]}</button>)}
        </div>
      </fieldset>
      {found && (
        <div className="place-inside">
          <label>{HOSTELS[hostel].partWord}
            <select value={found.block} onChange={(e) => go({ block: e.target.value })}>{found.blocks.map((b) => <option key={b} value={b}>{partName(hostel, b)}</option>)}</select>
          </label>
          <label>Floor
            <select value={found.floor} onChange={(e) => go({ floor: Number(e.target.value) })}>{found.floors.map((f) => <option key={f} value={f}>{floorName(f)}</option>)}</select>
          </label>
        </div>
      )}
      {found && (found.spots.length > 1 || !open.length) && (
        <fieldset>
          <legend>Which one?</legend>
          {open.length
            ? <div className="kind-choices">{open.map((p) => <button key={p.id} type="button" className="choice" aria-pressed={p.id === placeId} onClick={() => onChange(value, p.id)}>{labelOf(p)}</button>)}</div>
            : <p className="hint">The hostel office has closed this place. Choose another floor.</p>}
        </fieldset>
      )}
    </>
  );
}
