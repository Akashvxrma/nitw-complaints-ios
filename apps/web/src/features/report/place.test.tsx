// @vitest-environment happy-dom
import type { Residence } from '@complaints/shared';
import { PLACES } from '@complaints/shared/hostels';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { button, choose, click, render, selectOf, settle } from '../../test-dom';
import { EMPTY_FORM, type Form } from './form';
import { PlaceStep } from './PlaceStep';
import { sharedKinds, spotChoices } from './spots';

const rooms = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api-client', () => ({ apiBaseUrl: 'http://api.test', api: { api: { hostels: { ':hostel': { rooms: { $get: rooms } } } } } }));

const onFloor = PLACES.filter((p) => p.hostelCode === 'K18' && p.block === 'A' && p.floor === 3);
const room = onFloor.find((p) => p.kind === 'ROOM')!;
const home: Residence = { placeId: room.id, hostelCode: 'K18', block: 'A', floor: 3, roomLabel: room.label, since: 0, selfChangesLeft: 1 };
let form: Form;
let next: ReturnType<typeof vi.fn<() => void>>;

function Step({ start }: { start: Form }) {
  const [now, setNow] = useState(start);
  form = now;
  return <PlaceStep form={now} home={home} notice={null} set={(patch) => setNow((f) => ({ ...f, ...patch }))} onBack={() => {}} onNext={next} />;
}
const open = async (patch: Partial<Form> = {}) => (await render(<Step start={{ ...EMPTY_FORM, ...patch }} />)).host;

beforeEach(() => {
  next = vi.fn<() => void>();
  rooms.mockImplementation(async ({ query }: { query: { block: string; floor: number } }) =>
    Response.json({ rooms: PLACES.filter((p) => p.hostelCode === 'K18' && p.block === query.block && p.floor === query.floor).map((p) => ({ ...p, taken: 0 })) }));
});

describe('where is it', () => {
  it('takes one press for the resident’s own room, and never names anyone else’s', async () => {
    const host = await open();
    await click(button(host, 'My room'));
    expect(form.placeId).toBe(home.placeId);
    await click(button(host, 'Next'));
    expect(next).toHaveBeenCalledTimes(1);
    await click(button(host, 'A shared place'));
    expect(form.placeId).toBeNull();
    expect(button(host, 'Room')).toBeUndefined();
  });

  it('asks for the kind, then which one, on the resident’s own floor first', async () => {
    const host = await open();
    await click(button(host, 'A shared place'));
    await click(button(host.querySelector('.kind-choices')!, 'Washroom'));
    expect(selectOf(host, 'Floor')!.value).toBe('3');
    expect(host.textContent).toContain('Which one?');
    await click(button(host, 'Next'));
    expect(next).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    const second = onFloor.filter((p) => p.kind === 'WASHROOM')[1]!;
    await click(button(host, second.label));
    expect(form.placeId).toBe(second.id);
    // The one chosen is on the floor before, so another floor asks again.
    await choose(selectOf(host, 'Floor'), '4');
    expect(form.placeId).toBeNull();
  });

  it('opens on the place a door tag named', async () => {
    const tag = onFloor.find((p) => p.kind === 'WASHROOM')!;
    const host = await open({ placeId: tag.id });
    expect(button(host, tag.label)!.getAttribute('aria-pressed')).toBe('true');
  });

  it('draws the floor plan only when asked, and refuses a closed place', async () => {
    const tag = onFloor.find((p) => p.kind === 'WASHROOM')!;
    rooms.mockResolvedValue(Response.json({ rooms: [] }));
    const host = await open({ placeId: tag.id });
    await settle();
    expect(host.querySelector('.floor-plan')).toBeNull();
    await click(button(host, 'Next'));
    expect(next).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('closed this place');
  });
});

describe('short lists', () => {
  it('offer only kinds and floors that exist, nearest floor first', () => {
    for (const hostel of ['K18', 'MEGA'] as const) {
      for (const kind of sharedKinds(hostel)) {
        const at = spotChoices(hostel, kind, { block: 'A', floor: 5 });
        expect(at.spots.length, `${hostel} ${kind}`).toBeGreaterThan(0);
        expect(at.floors).toContain(at.floor);
        expect(at.spots.every((p) => p.kind === kind && p.block === at.block && p.floor === at.floor)).toBe(true);
      }
    }
  });
});
