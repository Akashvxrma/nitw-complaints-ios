import { floorName, type HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { useMemo } from 'react';
import { viewBoxOf } from './geometry';
import { floorKey, heatOf, type Count } from './heat';
import { stackOf } from './stack';

export type BuildingProps = {
  hostel: HostelCode;
  floors: Map<string, Count>;
  floor?: number;
  block?: string;
  onPick?: (floor: number, block: string) => void;
  label: string;
};

/**
 * The building as a stack of storeys, each part coloured by its open complaints. A picture to a screen reader and
 * out of the tab order: FloorList or the filters beside it offer every floor as a button or an option.
 */
export function BuildingStack({ hostel, floors, floor, block, onPick, label }: BuildingProps) {
  const { box, floors: storeys, rise } = useMemo(() => stackOf(hostel), [hostel]);
  const open = floor === undefined ? 0 : rise * 2.4;
  const drawn = { ...box, y: box.y - open, height: box.height + open };
  return (
    <svg className="stack-plan" viewBox={viewBoxOf(drawn)} role="img" aria-label={label} data-live={!!onPick}>
      {storeys.map(({ floor: level, base, parts }) => (
        // The storeys above the chosen one lift off, so it can be seen.
        <g key={level} className="storey" style={{ transform: `translateY(${floor !== undefined && level > floor ? -open : 0}px)` }} data-chosen={level === floor || undefined}>
          {parts.map((part) => <path key={part.block} className="storey-wall" d={part.walls} data-heat={heatOf(floors.get(floorKey(part.block, level)))} data-away={(!!block && part.block !== block) || undefined} onClick={onPick && (() => onPick(level, part.block))} />)}
          <path className="storey-base" d={base} />
          {parts.map((part) => (
            <path key={part.block} className="storey-roof" d={part.roof} data-heat={heatOf(floors.get(floorKey(part.block, level)))} data-away={(!!block && part.block !== block) || undefined} onClick={onPick && (() => onPick(level, part.block))}>
              <title>{`${HOSTELS[hostel].parts.find((p) => p.code === part.block)?.name}, ${floorName(level)}`}</title>
            </path>
          ))}
        </g>
      ))}
    </svg>
  );
}
