// How a place or a floor is coloured, in the drawings and in 3D. Red, amber and green mean status and nothing else.
import type { HostelLive } from '@complaints/shared';

export type Count = { open: number; overdue: number };
export type Heat = 'clear' | 'open' | 'late';

export const heatOf = (count: Count | undefined): Heat => (!count?.open ? 'clear' : count.overdue ? 'late' : 'open');

export function countWords(count: Count | undefined): string {
  if (!count?.open) return 'nothing open';
  return `${count.open} open${count.overdue ? `, ${count.overdue} late` : ''}`;
}

export const floorKey = (block: string, floor: number) => `${block}-${floor}`;
export type LiveIndex = { floors: Map<string, Count>; places: Map<string, Count> };

export function indexLive(live: HostelLive | undefined): LiveIndex {
  return {
    floors: new Map(live?.floors.map((f) => [floorKey(f.block, f.floor), f])),
    places: new Map(live?.places.map((p) => [p.placeId, p])),
  };
}

export const addUp = (counts: Iterable<Count | undefined>): Count => {
  const sum = { open: 0, overdue: 0 };
  for (const count of counts) {
    sum.open += count?.open ?? 0;
    sum.overdue += count?.overdue ?? 0;
  }
  return sum;
};
