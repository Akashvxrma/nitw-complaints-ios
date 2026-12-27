import { useMemo } from 'react';
import { BuildingStack, type BuildingProps } from '../hostel-plan/BuildingStack';
import { FloorPlan, type FloorPlanProps } from '../hostel-plan/FloorPlan';
import { HostelScene } from './HostelScene';
import { bandAt, buildingFile, buildingFrame, buildingPaints, isPlaceNode, nodeOf, placeOf, planFile, planFrame, planMarks, planPaints } from './views';

/** The whole building, tinted by its open complaints. */
export function BuildingView(props: BuildingProps) {
  const { hostel, floors, floor, block, onPick, label } = props;
  const paints = useMemo(() => buildingPaints(hostel, floors, floor, block), [hostel, floors, floor, block]);
  const frame = useMemo(() => buildingFrame(hostel), [hostel]);
  return (
    <HostelScene url={buildingFile(hostel)} paints={paints} frame={frame} label={label}
      isPlace={(name) => bandAt(name) !== null}
      onPick={(name) => {
        const band = bandAt(name);
        if (band) onPick?.(band.floor, band.block);
      }}>
      <BuildingStack {...props} />
    </HostelScene>
  );
}

/** One floor cut open. */
export function FloorView(props: FloorPlanProps) {
  const { hostel, floor, block, selected, mine, counts, canPick, onPick, label } = props;
  const paints = useMemo(() => planPaints(hostel, floor, { counts, selected, mine, block, canPick }), [hostel, floor, counts, selected, mine, block, canPick]);
  const marks = useMemo(() => planMarks(hostel, floor, paints), [hostel, floor, paints]);
  const frame = useMemo(() => planFrame(hostel, floor, block), [hostel, floor, block]);
  const pickable = (name: string) => {
    const place = isPlaceNode(name) ? placeOf(hostel, floor, name) : undefined;
    return place && (!block || place.block === block) && (canPick?.(place) ?? true) ? place : undefined;
  };
  return (
    <HostelScene url={planFile(hostel, floor)} paints={paints} frame={frame} marks={marks} label={label} isPlace={(name) => pickable(name) !== undefined}
      onPick={(name) => {
        const place = pickable(name);
        if (place && nodeOf(place) === name) onPick?.(place.id);
      }}>
      <FloorPlan {...props} />
    </HostelScene>
  );
}
