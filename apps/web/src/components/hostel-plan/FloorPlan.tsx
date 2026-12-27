import { type HostelCode, KIND_LABELS, type Place } from '@complaints/shared';
import { findPlace, HOSTELS, partName, placeIdOf, planFor } from '@complaints/shared/hostels';
import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { centreOf, flat, floorBox, nearestSpot, nextSpot, pathOf, viewBoxOf, type Direction } from './geometry';
import { countWords, heatOf, type Count } from './heat';

export type FloorPlanProps = {
  hostel: HostelCode;
  floor: number;
  /** Show only this part, large. */
  block?: string;
  selected?: string | null;
  /** The viewer's own room. */
  mine?: string | null;
  counts?: Map<string, Count>;
  /** What a door says when the office corrected it, and anything worth adding, such as "full". */
  noteOf?: (place: Place) => string | undefined;
  labelOf?: (place: Place) => string;
  canPick?: (place: Place) => boolean;
  onPick?: (placeId: string) => void;
  label: string;
};

const KEYS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const SIGN: Partial<Record<Place['kind'], string>> = { WASHROOM: 'WC', WATER_POINT: 'Water', LIFT: 'Lift', STAIRS: 'Stairs', OFFICE: 'Office', COMMON: 'Hall', MESS: 'Mess' };
/** Half of a 44 px target: a tap this close to a room counts as on it. */
const REACH_PX = 22;

/**
 * One storey, drawn from the hostel registry. It is one stop in the tab order: arrow keys move between the places
 * that can be picked, Enter or Space picks. Every page also offers the same places as plain selects.
 */
export function FloorPlan({ hostel, floor, block, selected, mine, counts, noteOf, labelOf, canPick, onPick, label }: FloorPlanProps) {
  const svg = useRef<SVGSVGElement>(null);
  const [at, setAt] = useState<string | null>(null);
  const shapes = useMemo(() => planFor(hostel, floor).map((slot) => {
    const id = placeIdOf(hostel, floor, slot);
    const ring = slot.poly.map(flat);
    return { id, block: slot.block, path: pathOf(ring), centre: centreOf(ring), place: findPlace(id)! };
  }), [hostel, floor]);
  const box = useMemo(() => floorBox(hostel, floor, block), [hostel, floor, block]);
  const { outline, courtyards } = HOSTELS[hostel];
  const inPlay = (s: (typeof shapes)[number]) => !!onPick && (!block || s.block === block) && (canPick?.(s.place) ?? true);
  const spots = shapes.filter(inPlay).map(({ id, centre }) => ({ id, at: centre }));
  // The one place that Tab reaches: where the arrows left off, else the picked one, else the first.
  const current = [at, selected, mine, spots[0]?.id].find((id) => spots.some((s) => s.id === id));

  const onKeyDown = (event: KeyboardEvent) => {
    if (!current) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPick?.(current);
      return;
    }
    const to = event.key === 'Home' ? spots[0]?.id : event.key === 'End' ? spots.at(-1)?.id : KEYS[event.key] && nextSpot(spots, current, KEYS[event.key]!);
    if (!to) return;
    event.preventDefault();
    setAt(to);
    svg.current?.querySelector<SVGPathElement>(`[data-place="${to}"]`)?.focus();
  };
  const onClick = (event: MouseEvent) => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return;
    const inside = (event.target as Element).closest<SVGElement>('[role="button"]')?.dataset.place;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const id = inside ?? nearestSpot(spots, [point.x, point.y], REACH_PX / matrix.a);
    if (!id) return;
    setAt(id);
    onPick?.(id);
  };
  const nameOf = (place: Place) => {
    const shown = labelOf?.(place) ?? place.label;
    const facts = [place.kind === 'ROOM' ? `Room ${shown}` : shown, partName(hostel, place.block)];
    if (place.id === mine) facts.push('your room');
    if (counts?.has(place.id)) facts.push(countWords(counts.get(place.id)));
    const note = noteOf?.(place);
    if (note) facts.push(note);
    return facts.join(', ');
  };

  return (
    <svg ref={svg} className="floor-plan" viewBox={viewBoxOf(box)} role="group" aria-label={onPick ? `${label}. Arrow keys move, Enter picks.` : label}
      data-close={!!block} onKeyDown={onKeyDown} onClick={onPick && onClick}>
      <path className="plan-floor" d={[outline, ...courtyards].map((ring) => pathOf(ring.map(flat))).join('')} />
      {shapes.map((shape) => {
        const { id, place } = shape;
        const live = inPlay(shape);
        return (
          <path key={id} d={shape.path} data-place={id} className="plan-place" data-kind={place.kind} data-heat={counts?.has(id) ? heatOf(counts.get(id)) : undefined}
            data-mine={id === mine || undefined} data-away={(!!block && shape.block !== block) || undefined} data-note={noteOf?.(place)}
            {...(live
              ? { role: 'button', tabIndex: id === current ? 0 : -1, 'aria-label': nameOf(place), 'aria-pressed': id === selected }
              : { 'aria-hidden': true, 'data-off': !!onPick })}>
            <title>{`${KIND_LABELS[place.kind]}: ${nameOf(place)}`}</title>
          </path>
        );
      })}
      <g className="plan-signs" aria-hidden="true">
        {shapes.filter((s) => (!block || s.block === block) && (block || SIGN[s.place.kind] !== 'Stairs')).map(({ id, place, centre: [x, y] }) => {
          const text = place.kind === 'ROOM' ? (block ? (labelOf?.(place) ?? place.label).slice(-2) : null) : SIGN[place.kind];
          return text && <text key={id} x={x} y={y} data-kind={place.kind} data-heat={counts?.has(id) ? heatOf(counts.get(id)) : undefined} data-selected={id === selected || undefined}>{text}</text>;
        })}
      </g>
    </svg>
  );
}
