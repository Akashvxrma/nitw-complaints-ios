// @vitest-environment happy-dom
import type { PlaceOption, SessionUser } from '@complaints/shared';
import { PLACES } from '@complaints/shared/hostels';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStore, setResidence, setSession } from '../../lib/session';
import { button, click, render, settle } from '../../test-dom';
import { ChangeRoom } from './ChangeRoom';
import { RegisterPage } from './RegisterPage';

const post = vi.hoisted(() => vi.fn());
const change = vi.hoisted(() => vi.fn());
const rooms = vi.hoisted(() => vi.fn());
const navigate = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api-client', () => ({ refreshSession: vi.fn(), apiBaseUrl: 'http://api.test', api: { api: { residence: { $post: post, change: { $post: change } }, hostels: { ':hostel': { rooms: { $get: rooms } } } } } }));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, Link: ({ children }: { children: string }) => <a>{children}</a> }));

const [free, full] = PLACES.filter((p) => p.hostelCode === 'K18' && p.block === 'A' && p.floor === 3 && p.kind === 'ROOM');
const option = (p: typeof free, taken: number): PlaceOption => ({ id: p!.id, block: 'A', floor: 3, kind: 'ROOM', label: p!.label, beds: 2, taken });
const student: SessionUser = { id: 'u', displayName: 'U', role: 'STUDENT', assignedHostels: [], assignedCategories: [], residence: null };
const home = { placeId: free!.id, hostelCode: 'K18' as const, block: 'A', floor: 3, roomLabel: free!.label, since: 0, selfChangesLeft: 1 };

beforeEach(() => {
  for (const mock of [post, change, rooms, navigate]) mock.mockReset();
  rooms.mockImplementation(async () => Response.json({ rooms: [option(free, 1), option(full, 2)] }));
  setSession(null); // nobody carries over from the test before
  setSession({ accessToken: 't', user: student });
});

async function toRoom() {
  const { host } = await render(<RegisterPage />);
  await click(button(host, '1.8K'));
  await click(button(host, 'Zone A'));
  await click(button(host, 'Floor 3'));
  await settle();
  return host;
}

describe('registering a room', () => {
  it('goes hostel, part, floor, room, and says how many beds are taken', async () => {
    const host = await toRoom();
    expect(host.querySelector('h1')?.textContent).toBe('Which room?');
    expect(button(host, free!.label)!.textContent).toContain('1 bed left');
    expect(button(host, full!.label)!.textContent).toContain('Full');
    expect(button(host, full!.label)!.disabled).toBe(true);
    expect(host.textContent).toContain('the hostel office can correct it');
  });

  it('registers only after a step that says it can be changed once', async () => {
    post.mockResolvedValue(Response.json({ residence: home }, { status: 201 }));
    const host = await toRoom();
    await click(button(host, free!.label));
    expect(post).not.toHaveBeenCalled();
    expect(host.textContent).toContain('You can change your room yourself once. After that, only the warden can move you.');
    await click(button(host, 'Yes, register'));
    await settle();
    expect(post).toHaveBeenCalledWith({ json: { placeId: free!.id } });
    expect(sessionStore.get().user?.residence).toEqual(home);
    expect(navigate).toHaveBeenCalledWith({ to: '/', replace: true });
  });

  it('goes back to the rooms when the last bed has just gone', async () => {
    post.mockResolvedValue(Response.json({ error: { code: 'ROOM_FULL', message: 'That room is full', request_id: 'r' } }, { status: 409 }));
    const host = await toRoom();
    await click(button(host, free!.label));
    await click(button(host, 'Yes, register'));
    await settle();
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('last bed');
    expect(host.querySelector('h1')?.textContent).toBe('Which room?');
    expect(host.querySelector('.big-choices [aria-pressed="true"]')).toBeNull();
    expect(sessionStore.get().user?.residence).toBeNull();
  });
});

it('goes back one question at a time, with the answers kept', async () => {
  const host = await toRoom();
  await click(button(host, 'Back'));
  expect(host.querySelector('h1')?.textContent).toBe('Which floor?');
  expect(button(host, 'Floor 3')!.getAttribute('aria-pressed')).toBe('true');
  await click(button(host, 'Back'));
  expect(button(host, 'Zone A')!.getAttribute('aria-pressed')).toBe('true');
});

describe('after being moved out', () => {
  it('stops at the hostel office when the API refuses a second registration', async () => {
    post.mockResolvedValue(Response.json({ error: { code: 'ROOM_CHANGE_USED', message: 'Moved out', request_id: 'r' } }, { status: 403 }));
    const host = await toRoom();
    await click(button(host, free!.label));
    await click(button(host, 'Yes, register'));
    await settle();
    expect(host.querySelector('h1')?.textContent).toBe('The hostel office must assign your room');
    expect(host.querySelector('.big-choices')).toBeNull();
  });

  it('says so at once to someone who loses the room while signed in, until they have one again', async () => {
    setSession({ accessToken: 't', user: { ...student, residence: home } });
    setResidence(null);
    setSession({ accessToken: 't2', user: student }); // a refresh does not forget it
    const { host } = await render(<RegisterPage />);
    expect(host.querySelector('h1')?.textContent).toBe('The hostel office must assign your room');
    setSession({ accessToken: 't3', user: { ...student, id: 'other' } });
    expect(sessionStore.get().movedOut).toBe(false);
  });
});

describe('changing it later', () => {
  it('is offered while the one change is left, and points to the warden after', async () => {
    const before = await render(<ChangeRoom home={home} open={false} onOpen={() => {}} />);
    expect(button(before.host, 'Change my room')).toBeDefined();
    const after = await render(<ChangeRoom home={{ ...home, selfChangesLeft: 0 }} open={false} onOpen={() => {}} />);
    expect(after.host.querySelector('button')).toBeNull();
    expect(after.host.textContent).toContain('ask the warden');
  });
});
