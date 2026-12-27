// @vitest-environment happy-dom
import type { Place } from '@complaints/shared';
import { HOSTELS, PLACES, planFor } from '@complaints/shared/hostels';
import { describe, expect, it, vi } from 'vitest';
import { key, render } from '../../test-dom';
import { FloorPlan } from './FloorPlan';

const shared = (p: Place) => p.kind !== 'ROOM';
const focused = () => document.activeElement?.getAttribute('data-place');
const setup = async (canPick?: (p: Place) => boolean) => {
  const onPick = vi.fn();
  const { host } = await render(<FloorPlan hostel="K18" floor={3} block="A" canPick={canPick} onPick={onPick} counts={new Map()} label="Third floor" />);
  return { onPick, svg: host.querySelector('svg')!, spots: [...host.querySelectorAll('[role="button"]')] };
};

describe('the floor plan by keyboard', () => {
  it('is one tab stop, and every place it offers has a name', async () => {
    const { spots } = await setup();
    expect(spots.filter((s) => s.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(spots.length).toBe(planFor('K18', 3).filter((s) => s.block === 'A').length);
    for (const spot of spots) expect(spot.getAttribute('aria-label')).toMatch(/Zone A/);
  });

  it('moves with the arrows, Home and End, and picks with Enter or Space', async () => {
    const { onPick, spots } = await setup();
    const start = spots.find((s) => s.getAttribute('tabindex') === '0')!;
    (start as SVGElement).focus();
    await key(start, 'End');
    expect(focused()).toBe(spots.at(-1)!.getAttribute('data-place'));
    await key(document.activeElement!, 'Home');
    expect(focused()).toBe(spots[0]!.getAttribute('data-place'));
    let moved = false;
    for (const arrow of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      const from = focused();
      await key(document.activeElement!, arrow);
      moved ||= focused() !== from;
    }
    expect(moved).toBe(true);
    await key(document.activeElement!, 'Enter');
    await key(document.activeElement!, ' ');
    expect(onPick.mock.calls).toEqual([[focused()], [focused()]]);
  });

  it('reaches every place with arrows alone', async () => {
    const { spots } = await setup(shared);
    const seen = new Set([spots[0]!.getAttribute('data-place')]);
    (spots[0] as SVGElement).focus();
    const queue = [...seen];
    while (queue.length) {
      const id = queue.pop()!;
      for (const arrow of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
        const from = document.querySelector<SVGElement>(`[data-place="${id}"]`)!;
        from.focus();
        // The keys act on where the focus last went by key, so go there first.
        await key(from, 'Home');
        const path = pathTo.get(id) ?? [];
        for (const step of path) await key(document.activeElement!, step);
        await key(document.activeElement!, arrow);
        const next = focused()!;
        if (!seen.has(next)) {
          seen.add(next);
          pathTo.set(next, [...path, arrow]);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(spots.length);
  });
  const pathTo = new Map<string, string[]>();

  it('offers only what may be picked', async () => {
    const { spots } = await setup(shared);
    const kinds = new Set(spots.map((s) => s.getAttribute('data-kind')));
    expect(kinds.has('ROOM')).toBe(false);
    expect(spots.length).toBeGreaterThan(0);
  });
});

it('draws every floor of both hostels from the registry', () => {
  for (const { code, levels } of Object.values(HOSTELS)) {
    for (let floor = 0; floor < levels; floor++) {
      expect(planFor(code, floor).length, `${code} ${floor}`).toBe(PLACES.filter((p) => p.hostelCode === code && p.floor === floor).length);
    }
  }
});
