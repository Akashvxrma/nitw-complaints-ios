import { floorName, type HostelCode } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { addUp, countWords, floorKey, heatOf, type Count } from './heat';

type Props = { hostel: HostelCode; floors: Map<string, Count>; block?: string; /** The floor in view, where picking one filters a list. */ value?: number; onPick: (floor: number) => void };

/** Every floor as a button, top floor first as in the building, with a cell per part. The keyboard's way into the model. */
export function FloorList({ hostel, floors, block, value, onPick }: Props) {
  const { levels, parts } = HOSTELS[hostel];
  const shown = parts.filter((p) => !block || p.code === block);
  return (
    <ol className="floor-list" aria-label="Floors, top to bottom">
      {Array.from({ length: levels }, (_, i) => levels - 1 - i).map((floor) => {
        const counts = shown.map((p) => ({ ...p, count: floors.get(floorKey(p.code, floor)) }));
        return (
          <li key={floor}>
            <button type="button" className="ghost" aria-current={value === floor || undefined} onClick={() => onPick(floor)}>
              <strong>{floorName(floor)}</strong>
              <span className="floor-cells" aria-hidden="true">
                {counts.map(({ code, count }) => <span key={code} data-heat={heatOf(count)}>{count?.open || ''}</span>)}
              </span>
              <span className="hint">{countWords(addUp(counts.map((c) => c.count)))}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
