// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { keepUpToDate } from './register';

afterEach(() => vi.useRealTimers());

function setup(controller: object | null) {
  const sw = Object.assign(new EventTarget(), { controller, register: vi.fn(async () => ({ update })) });
  const update = vi.fn(async () => undefined);
  const reload = vi.fn();
  let navigated: (event: { pathChanged: boolean }) => void = () => {};
  keepUpToDate({ subscribe: ((_type: string, listener: typeof navigated) => (navigated = listener)) as never }, sw as never, reload);
  return { sw, update, reload, go: (pathChanged = true) => navigated({ pathChanged }), takeOver: () => sw.dispatchEvent(new Event('controllerchange')) };
}

it('moves to a new release at the next page, never in the middle of one', () => {
  const { reload, go, takeOver } = setup({});
  go();
  takeOver();
  go(false); // a filter on the same page
  expect(reload).not.toHaveBeenCalled();
  go();
  expect(reload).toHaveBeenCalledTimes(1);
});

it('does not reload for the first worker, only for the one after it', () => {
  const { reload, go, takeOver } = setup(null);
  takeOver();
  go();
  expect(reload).not.toHaveBeenCalled();
  takeOver();
  go();
  expect(reload).toHaveBeenCalledTimes(1);
});

it('looks for a release when an app left open for an hour is opened again', async () => {
  vi.useFakeTimers();
  const { update } = setup({});
  await vi.advanceTimersByTimeAsync(0);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(update).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(3_600_000);
  document.dispatchEvent(new Event('visibilitychange'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(update).toHaveBeenCalledTimes(1);
});
